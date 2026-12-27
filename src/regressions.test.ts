import { access, mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { AstroConfig } from './astro.js'
import siteFiles from './integration.js'
import { encodeLoc } from './sitemap/compile.js'
import type { SiteFilesOptions } from './types.js'

interface BuildInput {
  options?: SiteFilesOptions
  config?: AstroConfig
  /** Built files: path below the output directory → `<head>` content */
  files?: Record<string, string>
  /** `pages` as Astro reports them */
  pages?: string[]
  fallbacks?: string[]
}

async function build({ options = {}, config = {}, files = {}, pages = [], fallbacks = [] }: BuildInput) {
  const outDir = await mkdtemp(join(tmpdir(), 'astro-site-files-'))
  for (const [path, head] of Object.entries(files)) {
    await mkdir(dirname(join(outDir, path)), { recursive: true })
    await writeFile(join(outDir, path), `<html><head>${head}</head><body></body></html>`)
  }
  const logs: string[] = []
  const log = (message: string) => void logs.push(message)
  const hooks = siteFiles(options).hooks as Record<string, (args: unknown) => Promise<void> | void>
  hooks['astro:config:setup']!({ config: { site: 'https://example.com', ...config } })
  hooks['astro:routes:resolved']!({
    routes: [{ type: 'page', fallbackRoutes: fallbacks.map(pathname => ({ type: 'fallback', pathname, fallbackRoutes: [] })) }],
  })
  const done = hooks['astro:build:done']!({
    pages: pages.map(pathname => ({ pathname })),
    dir: pathToFileURL(`${outDir}/`),
    logger: { info: log, warn: log, error: log },
  })
  return { outDir, logs, done: Promise.resolve(done) }
}

async function sitemapPaths(input: BuildInput): Promise<string[]> {
  const { outDir, done } = await build(input)
  await done
  const xml = await readFile(join(outDir, 'sitemap.xml'), 'utf-8')
  return [...xml.matchAll(/<loc>([^<]*)<\/loc>/g)].map(match => match[1]!)
}

const canonical = (href: string) => `<link rel="canonical" href="${href}">`

describe('written URLs', () => {
  it('percent-encodes <loc> and hreflang links while patterns match the readable path', async () => {
    const filtered: string[] = []
    const { outDir, done } = await build({
      options: {
        sitemap: {
          exclude: ['/entwürfe/'],
          priority: [{ pattern: '/über-uns/', priority: 0.3 }],
          filter: url => { filtered.push(url); return true },
          serialize: entry => (entry.loc.endsWith('/größe/') ? undefined : entry),
        },
      },
      config: { i18n: { defaultLocale: 'de', locales: ['de', 'en'] } },
      pages: ['über-uns/', 'en/über-uns/', 'entwürfe/', 'größe/'],
    })
    await done
    const xml = await readFile(join(outDir, 'sitemap.xml'), 'utf-8')
    expect([...xml.matchAll(/<loc>([^<]*)<\/loc>/g)].map(match => match[1])).toEqual([
      'https://example.com/%C3%BCber-uns/',
      'https://example.com/en/%C3%BCber-uns/',
    ])
    expect(xml).toContain('hreflang="en" href="https://example.com/en/%C3%BCber-uns/"')
    expect(xml).toContain('hreflang="x-default" href="https://example.com/%C3%BCber-uns/"')
    expect(xml).toContain('<priority>0.3</priority>')
    expect(xml).not.toMatch(/[äöüß]/)
    expect(filtered).toContain('https://example.com/über-uns/')
  })

  it('treats the readable and the encoded form of a URL as duplicates', async () => {
    const input: BuildInput = {
      options: { sitemap: { sources: [async () => [{ loc: '/%C3%BCber-uns/' }]] } },
      pages: ['über-uns/'],
    }
    expect(await sitemapPaths(input)).toEqual(['https://example.com/%C3%BCber-uns/'])
    const { logs, done } = await build(input)
    await done
    expect(logs.join('\n')).toContain('sitemap/duplicate-urls')
  })

  it('links translations when one is listed readable and the other encoded', async () => {
    const { outDir, done } = await build({
      options: { sitemap: { sources: [async () => [{ loc: '/%C3%BCber-uns/' }]] } },
      config: { base: '/für', i18n: { defaultLocale: 'de', locales: ['de', 'en'] } },
      pages: ['en/über-uns/'],
    })
    await done
    const xml = await readFile(join(outDir, 'sitemap.xml'), 'utf-8')
    expect(xml.match(/hreflang="x-default" href="https:\/\/example\.com\/f%C3%BCr\/%C3%BCber-uns\/"/g)).toHaveLength(2)
  })

  it.each([
    ['/a b/?q=ä&x=%20#ö', '/a%20b/?q=%C3%A4&x=%20#%C3%B6'],
    ['https://münchen.example/straße', 'https://xn--mnchen-3ya.example/stra%C3%9Fe'],
    ['https://example.com', 'https://example.com'],
    ['https://example.com/%c3%bc/?a=(1)&b=[2]', 'https://example.com/%c3%bc/?a=(1)&b=[2]'],
  ])('writes %s as %s', (loc, expected) => {
    expect(encodeLoc(loc)).toBe(expected)
  })
})

describe('source entries', () => {
  it('treats only http:// and https:// URLs as absolute', async () => {
    expect(await sitemapPaths({
      options: {
        sitemap: {
          sources: [async () => [
            { loc: 'http-caching/' },
            { loc: 'https/' },
            { loc: '/http2/' },
            { loc: 'http://other.example/a/' },
            { loc: 'HTTPS://other.example/b/' },
          ]],
        },
      },
      config: { base: '/docs' },
    })).toEqual([
      'https://example.com/docs/http-caching/',
      'https://example.com/docs/https/',
      'https://example.com/docs/http2/',
      'http://other.example/a/',
      'HTTPS://other.example/b/',
    ])
  })
})

describe('canonical comparison', () => {
  it('keeps pages whose canonical is the percent-encoded form of their path', async () => {
    expect(await sitemapPaths({
      files: {
        'über-uns/index.html': canonical('https://example.com/%C3%BCber-uns/'),
        'straße/index.html': canonical('https://example.com/stra%c3%9fe/'),
      },
      pages: ['über-uns/', 'straße/'],
    })).toEqual(['https://example.com/%C3%BCber-uns/', 'https://example.com/stra%C3%9Fe/'])
  })

  it('keeps pages whose canonical names Astro site while sitemap.siteUrl differs', async () => {
    expect(await sitemapPaths({
      options: { sitemap: { siteUrl: 'https://www.example.org' } },
      config: { site: 'https://preview.example.com', base: '/docs' },
      files: {
        'about/index.html': canonical('https://preview.example.com/docs/about/'),
        'team/index.html': canonical('https://www.example.org/docs/team/'),
        'old/index.html': canonical('https://preview.example.com/docs/about/'),
      },
      pages: ['about/', 'team/', 'old/'],
    })).toEqual(['https://www.example.org/docs/about/', 'https://www.example.org/docs/team/'])
  })

  it.each(['/index.html', '/index', '/'])('treats %s as the start page', async path => {
    expect(await sitemapPaths({
      config: { build: { format: 'file' } },
      files: { 'index.html': canonical(`https://example.com${path}`) },
      pages: [''],
    })).toEqual(['https://example.com/'])
  })

  it('lists an extensionless canonical of a .html page as written there', async () => {
    expect(await sitemapPaths({
      config: { build: { format: 'file' } },
      files: {
        'about.html': canonical('https://example.com/about'),
        'team.html': canonical('https://example.com/team/'),
        'contact.html': canonical('https://example.com/contact.html'),
        'other.html': canonical('https://example.com/about'),
      },
      pages: ['about', 'team', 'contact', 'other'],
    })).toEqual(['https://example.com/about', 'https://example.com/team/', 'https://example.com/contact.html'])
  })

  it('resolves a relative canonical against the page', async () => {
    expect(await sitemapPaths({
      files: { 'a/index.html': canonical('./'), 'b/index.html': canonical('../a/') },
      pages: ['a/', 'b/'],
    })).toEqual(['https://example.com/a/'])
  })
})

describe('build.format: preserve', () => {
  const files = { 'blog/index.html': '', 'about.html': '', 'hidden/index.html': '<meta name="robots" content="noindex">' }
  const pages = ['blog', 'about', 'hidden']

  it('lists index pages as directories and reads their metadata', async () => {
    expect(await sitemapPaths({ config: { build: { format: 'preserve' } }, files, pages }))
      .toEqual(['https://example.com/blog/', 'https://example.com/about.html'])
  })

  it('leaves the slash out with trailingSlash: never', async () => {
    expect(await sitemapPaths({ config: { build: { format: 'preserve' }, trailingSlash: 'never' }, files, pages }))
      .toEqual(['https://example.com/blog', 'https://example.com/about.html'])
  })
})

describe('i18n fallback routes', () => {
  const files = { 'de/index.html': '', 'de/about/index.html': '' }

  it('use the same form as built pages and cause no duplicate', async () => {
    const input = { files, pages: ['de/'], fallbacks: ['/de', '/de/about'] }
    expect(await sitemapPaths(input)).toEqual(['https://example.com/de/', 'https://example.com/de/about/'])
    const { logs, done } = await build(input)
    await done
    expect(logs.join('\n')).not.toContain('sitemap/duplicate-urls')
  })

  it('stay without a slash with trailingSlash: never', async () => {
    expect(await sitemapPaths({ config: { trailingSlash: 'never' }, files, pages: ['de'], fallbacks: ['/de/about'] }))
      .toEqual(['https://example.com/de', 'https://example.com/de/about'])
  })
})

describe('page matching', () => {
  it('excludes every match of a RegExp with the g flag', async () => {
    expect(await sitemapPaths({
      options: { sitemap: { exclude: [/\/drafts\//g] } },
      pages: ['drafts/a/', 'drafts/b/', 'drafts/c/', 'about/'],
    })).toEqual(['https://example.com/about/'])
  })

  it('reads unquoted attributes of minified HTML', async () => {
    expect(await sitemapPaths({
      files: {
        'a/index.html': '<meta name=robots content=noindex>',
        'b/index.html': '<link rel=canonical href=https://example.com/c/>',
        'c/index.html': '<meta http-equiv=refresh content="0;url=/d/">',
        'd/index.html': '<link rel=canonical href=https://example.com/d/>',
      },
      pages: ['a/', 'b/', 'c/', 'd/'],
    })).toEqual(['https://example.com/d/'])
  })
})

describe('output paths and invalid values', () => {
  it('creates the directory of a nested rss or sitemap filename', async () => {
    const { outDir, done } = await build({
      options: {
        sitemap: { output: { filename: 'maps/sitemap.xml' } },
        rss: { title: 'Blog', description: 'Posts', filename: 'blog/rss.xml', getItems: () => [] },
      },
    })
    await done
    await access(join(outDir, 'maps/sitemap.xml'))
    await access(join(outDir, 'blog/rss.xml'))
  })

  it.each([0, -1, Number.NaN])('rejects sitemap.output.maxUrls: %s', async maxUrls => {
    const { done } = await build({ options: { sitemap: { output: { maxUrls } } }, pages: [''] })
    await expect(done).rejects.toThrow('sitemap.output.maxUrls must be at least 1')
  })

  it('reports an invalid expires Date before it stops the build', async () => {
    const { logs, done } = await build({
      options: { security: { contact: 'mailto:security@example.com', expires: new Date('nope') } },
    })
    await expect(done).rejects.toThrow('security.expires is an invalid Date')
    expect(logs.join('\n')).toContain('[security/invalid-expires]')
  })

  it('skips security.txt with a warning when contact is an empty list', async () => {
    const { outDir, logs, done } = await build({ options: { security: { contact: [] } } })
    await done
    expect(logs.join('\n')).toContain('security: requires a contact field')
    await expect(access(join(outDir, '.well-known/security.txt'))).rejects.toThrow()
  })
})
