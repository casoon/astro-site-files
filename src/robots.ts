import type { AgentRule, BotAction, RegistryBot, RobotsOptions } from './types.js'
import { defaultRegistry } from './registry.js'
import { PRESETS, type PresetConfig, type TrainingRule } from './presets.js'

/** One `User-agent` group of the file. `Content-Signal` applies per group, like every other rule. */
export interface RobotsGroup extends AgentRule {
  contentSignal?: string
}

function resolveAction(
  bot: RegistryBot,
  bots: Record<string, BotAction>,
  groups: NonNullable<RobotsOptions['groups']>,
  training?: TrainingRule,
  userVerifiedAi?: BotAction,
): BotAction {
  if (bots[bot.id] !== undefined) return bots[bot.id]!

  const cats = bot.categories

  if (bot.verified === false && cats.includes('unknown-ai') && groups.unknownAi) {
    return groups.unknownAi
  }
  if (cats.includes('search') && groups.searchEngines) {
    return groups.searchEngines
  }
  if (cats.includes('archive') && groups.archives) {
    return groups.archives
  }
  if (cats.includes('seo-scanner') && groups.seoScanners) {
    return groups.seoScanners
  }
  // The training rule belongs to the preset, so an explicit `groups.verifiedAi` replaces it.
  const userGroupApplies = userVerifiedAi !== undefined && bot.verified !== false
  if (training && !userGroupApplies && cats.includes('ai-training')) {
    const trainingOnly = !cats.some(c => c === 'ai-search' || c === 'ai-input')
    if (training.scope === 'any' || trainingOnly) return training.action
  }
  if (
    bot.verified !== false &&
    cats.some(c => c === 'ai-search' || c === 'ai-input' || c === 'ai-training') &&
    groups.verifiedAi
  ) {
    return groups.verifiedAi
  }
  if (cats.includes('unknown-ai') && groups.unknownAi) {
    return groups.unknownAi
  }

  return bot.defaultAction ?? 'inherit'
}

function userAgentsOf(rule: AgentRule): string[] {
  return Array.isArray(rule.userAgent) ? rule.userAgent : [rule.userAgent]
}

function compileRegistryRules(options: RobotsOptions, preset: PresetConfig): RobotsGroup[] {
  if (!options.preset && !options.bots && !options.groups) return []

  const mergedBots: Record<string, BotAction> = { ...preset.bots, ...options.bots }
  const mergedGroups: NonNullable<RobotsOptions['groups']> = { ...preset.groups, ...options.groups }

  // Keyed by id: an `extraBots` entry with a built-in id replaces that bot.
  const registry = new Map([...defaultRegistry, ...(options.extraBots ?? [])].map(bot => [bot.id, bot]))
  // Crawlers merge all groups naming them, and `Allow: /` beats an equally long
  // `Disallow: /` (RFC 9309 §2.2.2) — a generated allow block would lift the block.
  const blockedByAgents = new Set(
    (options.agents ?? [])
      .filter(agent => agent.disallow?.includes('/'))
      .flatMap(userAgentsOf)
      .map(ua => ua.toLowerCase()),
  )
  const rules: RobotsGroup[] = []

  for (const bot of registry.values()) {
    const action = resolveAction(bot, mergedBots, mergedGroups, preset.training, options.groups?.verifiedAi)
    if (action === 'inherit') continue
    if (action === 'disallow') {
      rules.push({ userAgent: bot.userAgents, disallow: ['/'] })
      continue
    }
    const userAgent = bot.userAgents.filter(ua => !blockedByAgents.has(ua.toLowerCase()))
    if (userAgent.length > 0) rules.push(allowRule(userAgent, options))
  }

  return rules
}

function formatContentSignal(signal: RobotsOptions['contentSignal']): string | undefined {
  if (!signal) return undefined
  if (typeof signal === 'string') return signal.trim() || undefined
  const parts: string[] = []
  if (signal.aiTrain) parts.push(`ai-train=${signal.aiTrain}`)
  if (signal.search) parts.push(`search=${signal.search}`)
  if (signal.aiInput) parts.push(`ai-input=${signal.aiInput}`)
  return parts.length > 0 ? parts.join(', ') : undefined
}

/**
 * A crawler obeys only the single most specific group that matches it, so a bot
 * that gets its own block would otherwise ignore the global `User-agent: *`
 * rules entirely. Repeat them inside every allow block.
 *
 * Disallow blocks stay bare `Disallow: /` — a global `Allow:` must not punch a
 * hole into a bot that was deliberately blocked outright.
 */
function allowRule(userAgent: string[], options: RobotsOptions): RobotsGroup {
  // Under RFC 9309 §2.2.2 an equal-length `Allow: /` beats `Disallow: /`, so
  // do not inject `Allow: /` when the user explicitly disallowed `/`.
  const hasRootDisallow = options.disallow?.includes('/') ?? false
  const allowPaths = hasRootDisallow ? [...(options.allow ?? [])] : ['/', ...(options.allow ?? [])]
  const rule: RobotsGroup = { userAgent, contentSignal: formatContentSignal(options.contentSignal) }
  if (allowPaths.length) rule.allow = allowPaths
  if (options.disallow?.length) rule.disallow = options.disallow
  if (options.crawlDelay !== undefined) rule.crawlDelay = options.crawlDelay
  return rule
}

/** The `User-agent: *` group. */
function globalRule(options: RobotsOptions, preset: PresetConfig): RobotsGroup {
  const allow = [...(options.allow ?? [])]
  const disallow = [...(options.disallow ?? [])]
  /**
   * A crawler that has no group of its own falls back to `User-agent: *`, so an
   * empty global group means every bot missing from the registry may crawl
   * freely. Presets that block by default close that gap here.
   */
  if (preset.globalDisallow) disallow.push('/')
  /**
   * RFC 9309 requires at least one rule per group. Without one, parsers that
   * merge consecutive `User-agent` lines hand `*` the rules of the next group,
   * others ignore the group — so state the permissive default explicitly.
   */
  if (allow.length === 0 && disallow.length === 0) allow.push('/')
  return {
    userAgent: '*',
    allow,
    disallow,
    crawlDelay: options.crawlDelay,
    contentSignal: formatContentSignal(options.contentSignal),
  }
}

/** Every group of the file in output order, the global one first. */
export function compileRobotsGroups(options: RobotsOptions): RobotsGroup[] {
  const preset: PresetConfig = options.preset ? PRESETS[options.preset] : {}
  return [globalRule(options, preset), ...compileRegistryRules(options, preset), ...(options.agents ?? [])]
}

/** Length of the longest pattern matching `path`, -1 without a match. */
function longestMatch(patterns: string[], path: string): number {
  const lengths = patterns
    .filter(pattern => pattern !== '')
    .filter(pattern => {
      const source = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replaceAll('*', '.*').replace(/\\\$$/, '$')
      return new RegExp(`^${source}`).test(path)
    })
    .map(pattern => pattern.length)
  return Math.max(-1, ...lengths)
}

/** RFC 9309: groups naming the crawler apply together, else `*`; the longest match wins, a tie allows. */
export function isPathAllowed(groups: RobotsGroup[], userAgent: string, path: string): boolean {
  const groupsFor = (name: string) =>
    groups.filter(group => userAgentsOf(group).some(ua => ua.toLowerCase() === name.toLowerCase()))
  const own = groupsFor(userAgent)
  const rules = own.length > 0 ? own : groupsFor('*')
  return longestMatch(rules.flatMap(r => r.allow ?? []), path) >= longestMatch(rules.flatMap(r => r.disallow ?? []), path)
}

function renderGroup(group: RobotsGroup): string {
  const lines = userAgentsOf(group).map(ua => `User-agent: ${ua}`)
  for (const path of group.allow ?? []) lines.push(`Allow: ${path}`)
  for (const path of group.disallow ?? []) lines.push(`Disallow: ${path}`)
  if (group.crawlDelay !== undefined) lines.push(`Crawl-delay: ${group.crawlDelay}`)
  if (group.contentSignal) lines.push(`Content-Signal: ${group.contentSignal}`)
  return lines.join('\n')
}

export function renderRobotsTxt(
  options: RobotsOptions,
  siteUrl?: string,
  /** Filename the sitemap writer actually produced — `sitemap-index.xml` in index mode. */
  sitemapFilename = 'sitemap.xml',
): string {
  const blocks = compileRobotsGroups(options).map(renderGroup)

  if (options.sitemap !== false) {
    const sitemapUrl =
      typeof options.sitemap === 'string'
        ? options.sitemap
        : siteUrl
          ? `${siteUrl.replace(/\/$/, '')}/${sitemapFilename}`
          : undefined
    if (sitemapUrl) {
      blocks.push(`Sitemap: ${sitemapUrl}`)
    }
  }

  return blocks.join('\n\n') + '\n'
}
