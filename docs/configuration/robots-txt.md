---
title: robots.txt
description: Crawl rules from a preset, per-group and per-bot overrides, explicit agent blocks and an automatic Sitemap line.
order: 1
---

Enabled by default. `robots: false` turns it off; `robots: true` or `{}` writes a file that
allows every crawler and references the sitemap.

## Options

```ts
interface RobotsOptions {
  disallow?: string[]
  allow?: string[]
  /** true = derive from site URL, string = explicit URL, false = omit */
  sitemap?: boolean | string
  crawlDelay?: number
  contentSignal?: string | ContentSignalOptions
  preset?: Preset
  bots?: Record<string, BotAction>
  groups?: {
    searchEngines?: BotAction
    verifiedAi?: BotAction
    unknownAi?: BotAction
    seoScanners?: BotAction
    archives?: BotAction
  }
  extraBots?: RegistryBot[]
  agents?: AgentRule[]
}

type BotAction = 'allow' | 'disallow' | 'inherit'
type Preset = 'seoOnly' | 'citationFriendly' | 'openToAi' | 'blockTraining' | 'lockdown'

interface ContentSignalOptions {
  aiTrain?: 'yes' | 'no'
  search?: 'yes' | 'no'
  aiInput?: 'yes' | 'no'
}
```

| Option | Default | Effect |
| --- | --- | --- |
| `disallow`, `allow` | `[]` | Path rules for `User-agent: *` |
| `crawlDelay` | – | `Crawl-delay` for `User-agent: *` |
| `contentSignal` | – | `Content-Signal` line in `User-agent: *` and every allowed bot block, see [below](#content-signal) |
| `sitemap` | `true` | `Sitemap:` line: derived from `site` and `base`, an explicit URL, or none |
| `preset` | – | Group defaults and bot rules in one step, see below |
| `groups` | – | Action for a whole bot group; overrides the preset |
| `bots` | – | Action per bot id; overrides groups and preset |
| `extraBots` | `[]` | Bots added to the built-in registry; an entry with a built-in id replaces that bot |
| `agents` | `[]` | Explicit rule blocks, appended as written |

`allow` emits `Allow: /`, `disallow` emits `Disallow: /`, `inherit` emits no block for that bot,
so `User-agent: *` applies.

## Presets

| Preset | searchEngines | verifiedAi | unknownAi | seoScanners | archives |
| --- | --- | --- | --- | --- | --- |
| `seoOnly` | allow | disallow | disallow | inherit | disallow |
| `citationFriendly` | allow | allow | disallow | inherit | inherit |
| `openToAi` | allow | allow | allow | inherit | allow |
| `blockTraining` | allow | allow | disallow | inherit | disallow |
| `lockdown` | disallow | disallow | disallow | disallow | disallow |

Two presets also rule on a bot's training purpose, unless you set `groups.verifiedAi` yourself:
`blockTraining` blocks every bot with an `ai-training` category, `citationFriendly` only those whose *sole*
purpose is training. So `meta-externalagent`, which both fetches pages for Meta AI and collects
training data, is blocked by `blockTraining` and allowed by `citationFriendly`, while `GPTBot` and
`ClaudeBot`, which only collect training data, are blocked by both. `Google-Extended` counts as
dual-purpose too: besides training, it decides whether the Gemini app may ground answers on your
pages and link to them. Claude's answers and search use `Claude-User` and `Claude-SearchBot`,
which both presets allow.
Both rules read the registry's categories, so a bot added later is covered without touching the
preset.

**Crawlers missing from the registry** fall back to `User-agent: *`. For `seoOnly`,
`citationFriendly` and `blockTraining` that group stays permissive by design — blocking it would
shut out search engines the registry does not list, so those presets can only block what they
know. `lockdown` instead emits a blanket `Disallow: /` there and does not depend on registry
coverage. A global group without any `allow`, `disallow` or preset rule gets an explicit
`Allow: /`, because [RFC 9309](https://www.rfc-editor.org/rfc/rfc9309) expects at least one rule per group.
With `disallow: ['/']` set, allowed bots get no extra `Allow: /`: under RFC 9309 an equally long
`Allow` wins over `Disallow`, so it would open the site again.

Precedence, highest first: `bots`, then `groups`, then the preset.

## Bot registry

The registry (`defaultRegistry`, version `2026-11-27`) knows 65 crawlers. Each one falls into the
first group that matches it:

| Group | Bots | Examples |
| --- | --- | --- |
| `searchEngines` | 5 | Googlebot, GoogleOther, Bingbot, DuckDuckBot, Applebot |
| `verifiedAi` | 46 | GPTBot, ClaudeBot, Claude-SearchBot, PerplexityBot, MistralAI-Index, GrokBot, DeepSeekBot, meta-externalagent |
| `unknownAi` | 8 | Diffbot, FirecrawlAgent, ImagesiftBot, Crawlspace |
| `seoScanners` | 4 | AhrefsBot, SemrushBot, MJ12bot, DotBot |
| `archives` | 2 | ia_archiver, archive.org_bot |

`defaultRegistry` lists every entry, `REGISTRY_VERSION` the ISO date of the last update.

Categories say what a bot is *for*, not who runs it, because the presets rule on them:

| Category | Meaning |
| --- | --- |
| `search` | Classic search engine index |
| `ai-search` | Builds an index an AI product answers from |
| `ai-input` | Fetches a page on demand for an assistant or agent |
| `ai-training` | Content may end up in a model's training set |
| `unknown-ai` | AI-adjacent, purpose not documented by the operator |
| `seo-scanner` | Backlink and SEO analysis |
| `archive` | Web archive |

`verified: false` marks bots whose operator publishes no crawler policy; `unknownAi` targets
exactly those.

Add your own with `extraBots`; each entry needs `id`, `provider`, `userAgents` and `categories`.

## Global rules inside bot groups

A crawler obeys only the most specific group that matches it ([RFC 9309](https://www.rfc-editor.org/rfc/rfc9309)).
So a bot with its own `Allow: /` block would ignore a `Disallow: /admin/` under `User-agent: *`.
The integration therefore repeats `allow`, `disallow`, `crawlDelay` and `contentSignal` inside every
generated **allow** block. Blocked bots keep a bare `Disallow: /`. Explicit `agents` blocks stay
exactly as written.

Crawlers read all blocks that name them as one. When an `agents` block contains `Disallow: /`, the
generated allow block for that user agent is therefore left out, because its `Allow: /` would win
over the equally long `Disallow: /`. Any other `agents` block is added to the generated one.

```ts
siteFiles({
  robots: { preset: 'seoOnly', disallow: ['/admin/'] },
})
```

Output, shortened (the full file has one block per registry bot):

```text
User-agent: *
Disallow: /admin/

User-agent: Googlebot
Allow: /
Disallow: /admin/

User-agent: Bingbot
Allow: /
Disallow: /admin/

User-agent: DuckDuckBot
Allow: /
Disallow: /admin/

User-agent: ia_archiver
Disallow: /

User-agent: GPTBot
Disallow: /

Sitemap: https://example.com/sitemap.xml
```

## Without a preset

```ts
siteFiles({
  robots: {
    disallow: ['/admin/', '/private/'],
    allow: ['/admin/public/'],
    crawlDelay: 2,
    agents: [{ userAgent: 'Googlebot', crawlDelay: 1 }],
  },
})
```

```text
User-agent: *
Allow: /admin/public/
Disallow: /admin/
Disallow: /private/
Crawl-delay: 2

User-agent: Googlebot
Crawl-delay: 1

Sitemap: https://example.com/sitemap.xml
```

## Content-Signal

`contentSignal` adds a `Content-Signal` line to the `User-agent: *` group and to every allowed bot
block. It states how content may be used once it has been fetched: `search`, `ai-input` (answers in an assistant) and
`ai-train`. Pass the values as an object or the finished line as a string:

```ts
siteFiles({
  robots: {
    preset: 'citationFriendly',
    contentSignal: { search: 'yes', aiInput: 'yes', aiTrain: 'no' },
  },
})
```

```text
User-agent: *
Allow: /
Content-Signal: ai-train=no, search=yes, ai-input=yes

User-agent: Googlebot
Allow: /
Content-Signal: ai-train=no, search=yes, ai-input=yes
```

Off by default. The directive comes from a proposal (IETF aipref, used by Cloudflare) rather than
a standard, many crawlers ignore it, and Google Search Console can report it as an unknown
directive. The presets decide per bot with `Allow`/`Disallow`; `Content-Signal` only adds a stated
preference on top.

## Staging with lockdown

The configuration is plain JavaScript, so choose the preset from the environment there:

```ts
// astro.config.ts
const isProduction = process.env.DEPLOY_ENV === 'production'

export default defineConfig({
  site: 'https://example.com',
  integrations: [
    siteFiles({
      robots: { preset: isProduction ? 'citationFriendly' : 'lockdown' },
    }),
  ],
})
```

`DEPLOY_ENV` is a variable you set yourself per deployment; the package reads none. `lockdown`
writes `Disallow: /` for every group, including `User-agent: *`. This is a request to crawlers,
not access protection: keep staging behind authentication if it must stay private.

## The Sitemap line

With `sitemap: true` the URL is `site` + `base` + the file the sitemap writer produced:
`sitemap.xml`, your `output.filename`, or `sitemap-index.xml` in index mode. See
[site URL and base path](../../guides/site-url-and-base/) for how `base` is applied.

`robots.txt` is a request, not enforcement. Crawlers that ignore it, or do not identify
themselves, are not stopped by it.
