import type { AstroLogger } from './astro.js'
import { isRelativeLlmsUrl } from './llms.js'
import { compileRobotsGroups, isPathAllowed } from './robots.js'
import type { HumansOptions, LlmsFullPage, LlmsOptions, RobotsOptions, SecurityOptions } from './types.js'

export interface AuditIssue {
  level: 'info' | 'warn' | 'error'
  rule: string
  message: string
  help: string
}

export interface AuditOptions {
  /** Set to false to silence all build-time audit hints. Default: true */
  enabled?: boolean
  /** Rule IDs to suppress individually, e.g. ['llms/no-sections', 'humans/no-team'] */
  disable?: string[]
}

export function filterIssues(issues: AuditIssue[], options: AuditOptions | boolean | undefined): AuditIssue[] {
  if (options === false) return []
  if (typeof options === 'object') {
    if (options.enabled === false) return []
    if (options.disable?.length) {
      return issues.filter(i => !options.disable!.includes(i.rule))
    }
  }
  return issues
}

/** Logs every issue that survives `filterIssues` at its own level. */
export function reportIssues(
  logger: AstroLogger,
  issues: AuditIssue[],
  options: AuditOptions | boolean | undefined,
): void {
  for (const issue of filterIssues(issues, options)) {
    logger[issue.level](`[${issue.rule}] ${issue.message} — ${issue.help}`)
  }
}

// ── robots.txt ────────────────────────────────────────────────────────────────

const LEGAL_PATTERNS = [
  '/datenschutz',
  '/privacy',
  '/agb',
  '/terms',
  '/impressum',
  '/imprint',
  '/legal',
]

export interface RobotsAuditContext {
  siteUrl?: string
  hasLlms?: boolean
  hasLlmsFull?: boolean
}

export function auditRobots(options: RobotsOptions, context?: RobotsAuditContext): AuditIssue[] {
  const issues: AuditIssue[] = []

  const blockedLegal = (options.disallow ?? []).filter(path =>
    LEGAL_PATTERNS.some(p => path === p || path.startsWith(p + '/')),
  )
  if (blockedLegal.length > 0) {
    issues.push({
      level: 'warn',
      rule: 'robots/legal-pages-blocked',
      message: `Legal pages are disallowed in robots.txt: ${blockedLegal.join(', ')}`,
      help: 'Search engines cannot read noindex tags on blocked pages. Legal pages (Datenschutz, AGB, Impressum) are generally safe to crawl — consider removing these Disallow rules.',
    })
  }

  if (!isPathAllowed(compileRobotsGroups(options), 'Googlebot', '/')) {
    issues.push({
      level: 'warn',
      rule: 'robots/search-blocked',
      message: 'Search engine crawling is disabled in robots.txt',
      help: 'Verify this is intentional (e.g. staging environment). On production sites this prevents Google Search indexing.',
    })
  }

  if (options.sitemap !== false && typeof options.sitemap !== 'string' && context && !context.siteUrl) {
    issues.push({
      level: 'warn',
      rule: 'robots/no-sitemap-url',
      message: 'robots.txt has no Sitemap directive because no site URL is configured',
      help: 'Set `site` in astro.config.ts or pass `robots.sitemap` explicitly.',
    })
  }

  const globalRules = [{ userAgent: '*', allow: options.allow, disallow: options.disallow }]
  const blockedLlms = [
    ...(context?.hasLlms ? ['llms.txt'] : []),
    ...(context?.hasLlmsFull ? ['llms-full.txt'] : []),
  ].filter(name => !isPathAllowed(globalRules, '*', `/${name}`))
  if (blockedLlms.length > 0) {
    issues.push({
      level: 'warn',
      rule: 'robots/llms-blocked',
      message: `${blockedLlms.join(' and ')} ${blockedLlms.length === 1 ? 'is' : 'are'} generated but disallowed in robots.txt`,
      help: `Remove the blocking Disallow rule or add an explicit Allow for ${blockedLlms.map(name => `/${name}`).join(' and ')} so AI crawlers can fetch it.`,
    })
  }

  if (options.preset === 'citationFriendly' || options.preset === 'blockTraining') {
    const allowed = options.preset === 'citationFriendly'
    issues.push({
      level: 'info',
      rule: 'robots/google-extended-note',
      message: allowed
        ? 'Google-Extended is allowed (enables Gemini App grounding and Gemini training; Google Search & AI Overviews are controlled by Googlebot)'
        : 'Google-Extended is disallowed (blocks Gemini training and Gemini App grounding; Google Search & AI Overviews remain controlled by Googlebot)',
      help: 'Override via `bots: { "Google-Extended": "allow" | "disallow" }` if you prefer the opposite trade-off.',
    })
  }

  return issues
}

// ── llms.txt ──────────────────────────────────────────────────────────────────

export function auditLlms(options: LlmsOptions, siteUrl?: string): AuditIssue[] {
  const issues: AuditIssue[] = []

  if (!options.description) {
    issues.push({
      level: 'info',
      rule: 'llms/no-description',
      message: 'llms.txt has no description',
      help: 'Add a short summary of your site or company under `description`. AI models use this to understand your content at a glance.',
    })
  }

  const hasSections = (options.sections?.length ?? 0) > 0
  const hasSources = (options.sources?.length ?? 0) > 0

  if (!hasSections && !hasSources) {
    issues.push({
      level: 'info',
      rule: 'llms/no-sections',
      message: 'llms.txt has no sections',
      help: 'Add sections with links to key pages — contact, services, team, location, working method. This gives AI models structured access to your most important content.',
    })
  } else if (hasSections && !hasSources) {
    const totalLinks = options.sections!.reduce((sum, s) => sum + (s.links?.length ?? 0), 0)
    if (totalLinks === 0) {
      issues.push({
        level: 'info',
        rule: 'llms/sections-without-links',
        message: 'llms.txt sections have no links',
        help: 'Add `links` entries to your sections pointing to canonical pages on your site.',
      })
    }
  }

  if (!siteUrl) {
    const relative = (options.sections ?? [])
      .flatMap(s => s.links ?? [])
      .map(l => l.url)
      .filter(isRelativeLlmsUrl)
    if (relative.length > 0) {
      issues.push({
        level: 'warn',
        rule: 'llms/relative-links',
        message: `llms.txt keeps ${relative.length} relative link${relative.length === 1 ? '' : 's'}: ${relative.join(', ')}`,
        help: 'Set Astro\'s `site` (or `sitemap.siteUrl`) so the integration can prefix them, or write absolute URLs — llms.txt is read without page context, so a relative link resolves nowhere.',
      })
    }
  }

  return issues
}

/** MDX module lines and JSX component tags: what `entry.body` of an .mdx file carries. */
const MDX_SYNTAX = /^\s*(?:(?:import|export)\s|<[A-Z])/m

/** Fenced code blocks: an `import` shown as an example there is content, not MDX. */
const CODE_FENCE = /^(\s*)(`{3,}|~{3,})[^\n]*\n[\s\S]*?^\1\2[ \t]*$/gm

/** A YAML frontmatter block at the very start, as a raw .md/.mdx file carries it. */
const FRONTMATTER = /^\s*---\r?\n[\s\S]*?\r?\n---\s*(?:\r?\n|$)/

export function auditLlmsFull(pages: LlmsFullPage[], siteUrl?: string): AuditIssue[] {
  const issues: AuditIssue[] = []

  if (pages.length === 0) {
    issues.push({
      level: 'warn',
      rule: 'llms/full-no-pages',
      message: 'llms-full.txt has no pages',
      help: 'Add `pages` or `sources` to `llms.full`, or remove the option — the file holds only the llms.txt header otherwise.',
    })
  }

  const frontmatter = pages.filter(p => FRONTMATTER.test(p.markdown)).map(p => p.url)
  if (frontmatter.length > 0) {
    issues.push({
      level: 'warn',
      rule: 'llms/full-frontmatter',
      message: `llms-full.txt contains a frontmatter block in ${frontmatter.length} page${frontmatter.length === 1 ? '' : 's'}: ${frontmatter.join(', ')}`,
      help: 'Remove the leading `---` block when reading the file in your source function; the page title is already written as a heading.',
    })
  }

  const mdx = pages.filter(p => MDX_SYNTAX.test(p.markdown.replace(CODE_FENCE, ''))).map(p => p.url)
  if (mdx.length > 0) {
    issues.push({
      level: 'warn',
      rule: 'llms/full-mdx-syntax',
      message: `llms-full.txt contains MDX imports, exports or component tags in ${mdx.length} page${mdx.length === 1 ? '' : 's'}: ${mdx.join(', ')}`,
      help: 'The Markdown is written as given. Strip `import`/`export` lines and component tags in your source function, or pass the plain-Markdown variant of the page.',
    })
  }

  if (!siteUrl) {
    const relative = pages.map(p => p.url).filter(isRelativeLlmsUrl)
    if (relative.length > 0) {
      issues.push({
        level: 'warn',
        rule: 'llms/full-relative-links',
        message: `llms-full.txt keeps ${relative.length} relative Source URL${relative.length === 1 ? '' : 's'}: ${relative.join(', ')}`,
        help: 'Set Astro\'s `site` (or `sitemap.siteUrl`) so the integration can prefix them, or pass absolute URLs.',
      })
    }
  }

  return issues
}

// ── security.txt ──────────────────────────────────────────────────────────────

/** RFC 9116 §2.5.3: every Contact value has to be a URI, not a bare address. */
const CONTACT_URI = /^[a-z][a-z0-9+.-]*:/i

/** RFC 9116 §2.5.5: Expires is an RFC 3339 date-time, a bare date is not enough. */
const DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/i

export function auditSecurity(options: SecurityOptions): AuditIssue[] {
  const issues: AuditIssue[] = []

  const contacts = Array.isArray(options.contact) ? options.contact : [options.contact]
  const bareContacts = contacts.filter(c => c && !CONTACT_URI.test(c))
  if (bareContacts.length > 0) {
    issues.push({
      level: 'error',
      rule: 'security/contact-not-a-uri',
      message: `security.txt Contact is not a URI: ${bareContacts.join(', ')}`,
      help: 'RFC 9116 requires a URI scheme. Write "mailto:security@example.com", "https://example.com/security" or "tel:+49...", not a bare address.',
    })
  }

  if (!options.expires) {
    issues.push({
      level: 'warn',
      rule: 'security/no-expires',
      message: 'security.txt has no Expires field',
      help: 'RFC 9116 requires an Expires date so that outdated contact information is not trusted. Add `expires` as an ISO 8601 date string, e.g. "2027-01-01T00:00:00.000Z".',
    })
  } else {
    const expires = options.expires instanceof Date ? options.expires : new Date(options.expires)
    const isDateTime = options.expires instanceof Date || DATE_TIME.test(options.expires)
    if (Number.isNaN(expires.getTime()) || !isDateTime) {
      issues.push({
        level: 'error',
        rule: 'security/invalid-expires',
        message: `security.txt Expires is not a valid date-time: ${String(options.expires)}`,
        help: 'Use an ISO 8601 timestamp with time and offset, e.g. "2027-01-01T00:00:00.000Z", or a Date instance.',
      })
    } else if (expires.getTime() <= Date.now()) {
      issues.push({
        level: 'error',
        rule: 'security/expired',
        message: `security.txt expired on ${expires.toISOString()}`,
        help: 'Scanners discard an expired security.txt entirely. Move `expires` into the future — RFC 9116 recommends less than a year out.',
      })
    }
  }

  if (!options.policy) {
    issues.push({
      level: 'info',
      rule: 'security/no-policy',
      message: 'security.txt has no Policy field',
      help: 'Add a `policy` URL pointing to your security disclosure policy. This tells researchers how you handle reports.',
    })
  }

  return issues
}

// ── humans.txt ────────────────────────────────────────────────────────────────

export function auditHumans(options: HumansOptions): AuditIssue[] {
  const issues: AuditIssue[] = []

  if (!options.team?.length) {
    issues.push({
      level: 'info',
      rule: 'humans/no-team',
      message: 'humans.txt has no team entries',
      help: 'Add a `team` array with at least one member to credit the people behind the site.',
    })
  }

  if (!options.technology?.length) {
    issues.push({
      level: 'info',
      rule: 'humans/no-technology',
      message: 'humans.txt has no technology entries',
      help: 'Add a `technology` array listing the tools used to build the site (e.g. ["Astro", "TypeScript"]).',
    })
  }

  return issues
}
