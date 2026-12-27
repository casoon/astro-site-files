import { access, mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import {
  type AstroConfig,
  type AstroLogger,
  PLUGIN,
  buildSiteWithBase,
  i18nFromAstroConfig,
  resolveSiteUrls,
} from '../astro.js'
import { type AuditIssue, reportIssues } from '../audit.js'
import { READ_CONCURRENCY, mapLimit, readPageInfo } from '../page-scan.js'
import type { SiteFilesOptions } from '../types.js'
import { TODAY, deduplicateEntries, matchesPattern, resolveEntry } from './compile.js'
import { buildI18nLinks } from './i18n.js'
import { renderSitemapIndex, renderSitemapXml } from './render.js'
import { auditSitemap } from './audit.js'
import type { ResolvedSitemapEntry, SitemapEntry, SitemapOptions } from './types.js'

// Only structurally unambiguous paths belong here: generated site files, error
// pages and Astro internals. Path segments that merely *look* non-content
// (`/api/`, `/landing/`, `/drafts/`) are left to the user's `exclude`/`filter`,
// because a docs or marketing site can serve real pages under them.
const BUILT_IN_SKIP: RegExp[] = [
  /^\/sitemap(-index)?\.xml$/,
  /^\/robots\.txt$/,
  /^\/llms(-full)?\.txt$/,
  /^\/rss\.xml$/,
  /^\/feed\.xml$/,
  // Anchored: `/blog/404-error-pages-guide/` is a content page, not an error page.
  /\/(404|500)(\.html)?\/?$/,
  /^\/_/,
]

type SkipReason = 'built-in' | 'exclude' | 'filter'

/** Percent-encodes like a browser does, so `/über-uns/` equals `/%C3%BCber-uns/`. */
function comparableUrl(url: string, base?: string): string {
  return new URL(url, base).href
    .replace(/%[0-9a-f]{2}/gi, escape => escape.toUpperCase())
    .replace(/\/+$/, '')
}

/**
 * Path under which a page is canonical, or undefined when its canonical names
 * another page. `origins` are the hosts the page may name as its own: the one
 * used for `<loc>` and Astro's `site`, which layouts build the canonical from.
 *
 * The same file answers under several paths: `/`, `/index.html` and `/index`
 * count as one page, and `/about.html` whose canonical is `/about` is listed as `/about`.
 */
function canonicalPath(canonical: string | undefined, urlPath: string, origins: string[]): string | undefined {
  if (!canonical) return urlPath
  for (const origin of origins) {
    let target: string
    try {
      target = comparableUrl(canonical, `${origin}${urlPath}`)
    } catch {
      return urlPath
    }
    const isTarget = (path: string) => comparableUrl(`${origin}${path}`) === target
    if (isTarget(urlPath) || (urlPath.endsWith('/') && ['index.html', 'index'].some(name => isTarget(`${urlPath}${name}`)))) {
      return urlPath
    }
    if (urlPath.endsWith('.html')) {
      const withoutExtension = urlPath.slice(0, -'.html'.length)
      if (isTarget(withoutExtension)) return canonical.endsWith('/') ? `${withoutExtension}/` : withoutExtension
    }
  }
  return undefined
}

function fileExists(path: string): Promise<boolean> {
  return access(path).then(() => true, () => false)
}

/** URL path of a built page: Astro reports `blog` for both `blog.html` and `blog/index.html`. */
async function pageUrlPath(outDir: string, pathname: string, astroConfig: AstroConfig | undefined): Promise<string> {
  const urlPath = pathname.startsWith('/') ? pathname : `/${pathname}`
  const format = astroConfig?.build?.format
  if ((format !== 'file' && format !== 'preserve') || urlPath.endsWith('/')) return urlPath
  if (
    format === 'preserve' &&
    !(await fileExists(join(outDir, `${urlPath}.html`))) &&
    (await fileExists(join(outDir, urlPath, 'index.html')))
  ) {
    return astroConfig?.trailingSlash === 'never' ? urlPath : `${urlPath}/`
  }
  return `${urlPath}.html`
}

/** Fallback routes come as `/de/about`; bring them into the form Astro uses for `pages`. */
function fallbackPagePathname(pathname: string, astroConfig: AstroConfig | undefined): string {
  const bare = pathname.replace(/^\/|\/$/g, '')
  const isDirectory = (astroConfig?.build?.format ?? 'directory') === 'directory'
  return bare && isDirectory && astroConfig?.trailingSlash !== 'never' ? `${bare}/` : bare
}

function skipReason(
  urlPath: string,
  userExcludes: (string | RegExp)[],
  userFilter?: (url: string) => boolean,
  fullUrl?: string,
): SkipReason | undefined {
  if (BUILT_IN_SKIP.some(p => p.test(urlPath))) return 'built-in'
  if (userExcludes.some(p => matchesPattern(urlPath, p))) return 'exclude'
  if (userFilter && fullUrl && !userFilter(fullUrl)) return 'filter'
  return undefined
}

async function collectStaticEntries(
  outDir: string,
  pathnames: Set<string>,
  astroConfig: AstroConfig | undefined,
  sitemapOpts: SitemapOptions,
  effectiveSiteUrl: string,
  logger: AstroLogger,
): Promise<SitemapEntry[]> {
  const builtInSkipped: string[] = []
  const candidates: Array<{ urlPath: string; fullUrl: string }> = []

  for (const raw of pathnames) {
    const urlPath = await pageUrlPath(outDir, raw, astroConfig)
    const fullUrl = effectiveSiteUrl ? `${effectiveSiteUrl}${urlPath}` : urlPath
    const reason = skipReason(urlPath, sitemapOpts.exclude ?? [], sitemapOpts.filter, fullUrl)
    if (reason) {
      if (reason === 'built-in') builtInSkipped.push(urlPath)
      continue
    }
    candidates.push({ urlPath, fullUrl })
  }

  const infos = await mapLimit(candidates, READ_CONCURRENCY, c => readPageInfo(outDir, c.urlPath))

  const excludeNoindex = sitemapOpts.excludeNoindex !== false
  const excludeNonCanonical = sitemapOpts.excludeNonCanonical !== false
  // Without a site URL only the path can be compared; the host is a placeholder.
  const origins = [effectiveSiteUrl || 'http://localhost']
  if (astroConfig?.site) origins.push(buildSiteWithBase(String(astroConfig.site), astroConfig.base))
  const entries: SitemapEntry[] = []
  const redirectSkipped: string[] = []
  const noindexSkipped: string[] = []
  const nonCanonicalSkipped: string[] = []
  for (const [i, candidate] of candidates.entries()) {
    const info = infos[i]!
    if (info.isRedirect) {
      redirectSkipped.push(candidate.urlPath)
      continue
    }
    if (info.noindex && excludeNoindex) {
      noindexSkipped.push(candidate.urlPath)
      continue
    }
    const locPath = excludeNonCanonical
      ? canonicalPath(info.canonical, candidate.urlPath, origins)
      : candidate.urlPath
    if (locPath === undefined) {
      nonCanonicalSkipped.push(candidate.urlPath)
      continue
    }
    entries.push({
      loc: `${effectiveSiteUrl}${locPath}`,
      ...(info.lastmod ? { lastmod: info.lastmod } : {}),
      ...(info.changefreq ? { changefreq: info.changefreq } : {}),
      ...(info.priority !== undefined ? { priority: info.priority } : {}),
    })
  }

  logSkipped(builtInSkipped, 'excluded by built-in rules', logger)
  logSkipped(redirectSkipped, 'excluded as meta-refresh redirect pages', logger)
  logSkipped(noindexSkipped, 'excluded because of <meta name="robots" content="noindex">', logger)
  logSkipped(nonCanonicalSkipped, 'excluded because <link rel="canonical"> points to another URL', logger)
  return entries
}

function logSkipped(skipped: string[], label: string, logger: AstroLogger): void {
  if (skipped.length === 0) return
  const shown = skipped.slice(0, 10).join(', ')
  const rest = skipped.length - 10
  logger.info(
    `sitemap: ${skipped.length} path(s) ${label}: ${shown}`
    + (rest > 0 ? `, and ${rest} more` : ''),
  )
}

async function applySerialize(
  entries: ResolvedSitemapEntry[],
  serialize: SitemapOptions['serialize'],
): Promise<ResolvedSitemapEntry[]> {
  if (!serialize) return entries
  const serialized: ResolvedSitemapEntry[] = []
  for (const entry of entries) {
    const result = await serialize(entry)
    if (result !== undefined) serialized.push(result)
  }
  return deduplicateEntries(serialized)
}

async function writeSitemapOutput(
  outDir: string,
  entries: ResolvedSitemapEntry[],
  sitemapOpts: SitemapOptions,
  effectiveSiteUrl: string,
  logger: AstroLogger,
): Promise<string> {
  const maxUrls = sitemapOpts.output?.maxUrls ?? 50_000
  if (!(maxUrls >= 1)) throw new Error(`sitemap.output.maxUrls must be at least 1, got ${maxUrls}`)
  const filename = sitemapOpts.output?.filename ?? 'sitemap.xml'
  await mkdir(dirname(join(outDir, filename)), { recursive: true })
  const useIndex = sitemapOpts.output?.mode === 'index' || entries.length > maxUrls

  if (!useIndex) {
    const xml = renderSitemapXml(entries, `Generated by ${PLUGIN}`)
    await writeFile(join(outDir, filename), xml, 'utf-8')
    logger.info(`${filename} generated (${entries.length} URLs)`)
    return filename
  }

  const chunks: ResolvedSitemapEntry[][] = []
  for (let i = 0; i < entries.length; i += maxUrls) {
    chunks.push(entries.slice(i, i + maxUrls))
  }
  const indexEntries: Array<{ loc: string; lastmod: string }> = []
  for (let i = 0; i < chunks.length; i++) {
    const chunkFile = `sitemap-${i + 1}.xml`
    const xml = renderSitemapXml(chunks[i]!, `Part ${i + 1}/${chunks.length} — Generated by ${PLUGIN}`)
    await writeFile(join(outDir, chunkFile), xml, 'utf-8')
    indexEntries.push({
      loc: effectiveSiteUrl ? `${effectiveSiteUrl}/${chunkFile}` : `/${chunkFile}`,
      lastmod: TODAY,
    })
  }
  const indexXml = renderSitemapIndex(indexEntries)
  await writeFile(join(outDir, 'sitemap-index.xml'), indexXml, 'utf-8')
  logger.info(`sitemap-index.xml generated (${chunks.length} parts, ${entries.length} total URLs)`)
  return 'sitemap-index.xml'
}

export async function writeSitemap(
  outDir: string,
  options: SiteFilesOptions,
  astroConfig: AstroConfig | undefined,
  pages: Array<{ pathname: string }>,
  fallbackPathnames: string[],
  logger: AstroLogger,
): Promise<string> {
  const configured: SitemapOptions = typeof options.sitemap === 'object' ? options.sitemap : {}
  const sitemapOpts: SitemapOptions = {
    ...configured,
    i18n: configured.i18n ?? i18nFromAstroConfig(astroConfig),
  }

  const { siteUrl, effectiveSiteUrl } = resolveSiteUrls(sitemapOpts.siteUrl, astroConfig)

  const allPathnames = new Set([
    ...pages.filter(p => p?.pathname != null).map(p => p.pathname),
    ...fallbackPathnames.map(pathname => fallbackPagePathname(pathname, astroConfig)),
  ])

  const staticEntries = await collectStaticEntries(
    outDir,
    allPathnames,
    astroConfig,
    sitemapOpts,
    effectiveSiteUrl,
    logger,
  )
  const sourceEntries: SitemapEntry[] = []
  for (const source of sitemapOpts.sources ?? []) {
    sourceEntries.push(...await source())
  }

  const resolved: ResolvedSitemapEntry[] = [...staticEntries, ...sourceEntries].map(e =>
    resolveEntry(e, sitemapOpts, effectiveSiteUrl),
  )
  const issues: AuditIssue[] = auditSitemap(resolved, sitemapOpts, siteUrl)

  let entries = deduplicateEntries(resolved)
  entries = await applySerialize(entries, sitemapOpts.serialize)

  if (sitemapOpts.i18n && effectiveSiteUrl) {
    entries = buildI18nLinks(entries, sitemapOpts.i18n, effectiveSiteUrl)
  }

  reportIssues(logger, issues, options.audit)

  return writeSitemapOutput(outDir, entries, sitemapOpts, effectiveSiteUrl, logger)
}
