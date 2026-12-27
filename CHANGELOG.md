# Changelog

All notable changes to `@casoon/astro-site-files` are listed here. The format is based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project follows
[Semantic Versioning](https://semver.org/spec/v2.0.0.html): while it is at 0.x, a minor version
may change existing behaviour.

## [Unreleased]

## [0.9.3] - 2026-12-27

### Fixed

- **Sitemap:** `<loc>` and `hreflang` URLs are percent-encoded (`/%C3%BCber-uns/` instead of
  `/über-uns/`); the readable and the encoded form of a URL count as duplicates.
- **Sitemap:** relative `sources` entries that start with `http`, such as `http-caching/`, are no
  longer taken for absolute URLs.

## [0.9.2] - 2026-12-27

### Added

- **Pages:** German start page at `/de/` with a language switch in the header and `hreflang`
  links; docs and examples stay English.
- **Pages:** German guide at `/de/anleitung/`: setup, every generated file with its main options,
  presets, the build-time audit, subpath deployments and common mistakes. Linked from the German
  start page; the full reference stays English.
- **Pages:** the footer links the matching CASOON service page.

### Changed

- **Pages:** the project site uses the current shared theme (0.30.4).
- **Pages:** start page headings and copy describe what each file contains instead of what it
  promises.

### Fixed

- **Audit:** `robots/search-blocked` and `robots/llms-blocked` follow the rules a crawler would
  apply, so `disallow: ['/']` is reported and an explicit `allow` is respected; an `expires` without
  a time is reported as `security/invalid-expires`.
- **Docs:** [robots.txt](https://casoon.github.io/astro-site-files/docs/configuration/robots-txt/),
  [AI crawlers](https://casoon.github.io/astro-site-files/docs/guides/ai-crawlers/) and the README
  describe `ClaudeBot` as training-only, document `contentSignal` and list 65 registry bots,
  as released in 0.9.1.
- **Docs:** the [audit guide](https://casoon.github.io/astro-site-files/docs/guides/audit/) lists
  the four robots.txt rules added in 0.9.1; the
  [sitemap page](https://casoon.github.io/astro-site-files/docs/configuration/sitemap-xml/) states
  that `<lastmod>` comes from the page's own modified date and documents `excludeNonCanonical` and
  `includeDeprecatedTags`.
- **Robots:** an `agents` block with `Disallow: /` is no longer lifted by the generated `Allow: /`;
  an `extraBots` entry with a built-in id replaces that bot.
- **Robots:** `groups.verifiedAi` overrides the training rule of `citationFriendly` and
  `blockTraining`, as documented.
- **Robots:** `contentSignal` also appears in every allowed bot block; before, those bots never saw it.
- **RSS:** a `filename` with a directory (`blog/rss.xml`) no longer stops the build; the same goes for
  `sitemap.output.filename`.
- **Security:** an empty `contact` list writes no `security.txt` and logs a warning; an invalid `Date`
  in `expires` stops the build with a clear message.
- **Sitemap:** pages with non-ASCII paths, the start page with `build.format: 'file'`, pages with an
  extensionless or relative canonical and sites with a separate `sitemap.siteUrl` are no longer left
  out as non-canonical. Details:
  [sitemap.xml](https://casoon.github.io/astro-site-files/docs/configuration/sitemap-xml/#where-the-urls-come-from).
- **Sitemap:** index pages with `build.format: 'preserve'` and i18n fallback pages are listed under
  their real URL, without false duplicate warnings.
- **Sitemap:** `exclude` and rule patterns with the `g` flag match every page; `noindex` and canonical
  are read from unquoted attributes too; `output.maxUrls` below 1 is rejected instead of looping
  forever.

## [0.9.1] - 2026-11-28

### Changed

- **Pages:** the start page says in plain words what the plugin does: one card per generated file
  and four points on why the files stay correct, right below the hero.

### Fixed

- **Robots:** `ClaudeBot` counts as a training-only crawler, so `citationFriendly` blocks Anthropic
  training and keeps `Claude-SearchBot` and `Claude-User` allowed; `GoogleOther` is in the default
  bot list; an explicit `disallow: ["/"]` is no longer overridden by an added `Allow: /`
  (RFC 9309).
- **Robots:** option `contentSignal` writes a `Content-Signal` line; the audit hints at blocked
  search engines, a missing Sitemap URL, a blocked `llms.txt` and the `Google-Extended` duality.
- **Sitemap:** `<lastmod>` comes only from a page's own modified date (`article:modified_time`,
  `og:updated_time`, JSON-LD `dateModified`) instead of the build date; pages whose canonical
  points elsewhere are left out (`excludeNonCanonical`); a meta refresh anywhere in `<head>` is
  detected; `<changefreq>` and `<priority>` are optional (`includeDeprecatedTags`).
- **Pages:** the preset comparison lists `ClaudeBot` under training-only crawlers, which it is
  since its reclassification; the start page failed to build before.

## [0.9.0] - 2026-11-27

### Added

- **llms.txt:** option `llms.full` writes `llms-full.txt` with the full Markdown of the pages you
  pass (`pages`, `sources`), under the `llms.txt` header; four audit rules report empty output,
  leftover frontmatter, MDX syntax and unresolvable URLs. Details:
  [llms-full.txt](https://casoon.github.io/astro-site-files/docs/configuration/llms-txt/#llms-fulltxt).
- **Pages:** the project site publishes its own `llms-full.txt`, built from the Markdown pages in
  `docs/`.
- **Docs:** guide [AI crawlers, citations and training](https://casoon.github.io/astro-site-files/docs/guides/ai-crawlers/):
  which preset fits which goal, Google's separate controls, Common Crawl, archives and what
  robots.txt cannot enforce.

### Changed

- **Pages:** the start page compares the presets crawler group by crawler group, computed from
  the robots.txt each preset produces, and shows how the integration works and what the sitemap
  is built from.
- **Docs:** the README is a short overview that links the documentation instead of repeating it.

## [0.8.0] - 2026-11-27

### Added

- **Docs:** migration guide from `astro-crawler-policy`, a note on why no Content Signals are written, and a staging recipe with `lockdown`.

### Changed

- **Pages:** the project site uses the current shared theme (0.19.0).
- **Robots:** `Google-Extended` is classed as dual-purpose (`ai-search`, `ai-training`), because it
  also controls grounding and links in the Gemini app. `citationFriendly` now allows it;
  `blockTraining` and `seoOnly` still block it. Details:
  [Presets](https://casoon.github.io/astro-site-files/docs/configuration/robots-txt/#presets).


## [0.7.2] - 2026-11-08

### Changed

- **Pages:** the project site uses the current shared theme (0.12.6).
- **Site:** the footer follows the page language instead of always showing German text, and the
  start page now carries a release teaser, an FAQ and a closing link to the quickstart (theme 0.12.2).

### Fixed

- **Robots:** the global `User-agent: *` group is no longer written without a rule; when no
  `allow`, `disallow` or preset rule applies, it gets `Allow: /`. Parsers that merge
  consecutive `User-agent` lines handed it the rules of the next bot block before. Details:
  [Presets](https://casoon.github.io/astro-site-files/docs/configuration/robots-txt/#presets).

## [0.7.1] - 2026-10-26

### Added

- **Releases:** the Release workflow publishes the package to npm through trusted publishing, after approval in the `npm` environment — no npm token is stored anywhere and the package carries a provenance statement.


## [0.7.0] - 2026-10-24

### Added

- **Audit:** rule `llms/relative-links` (`warn`) for relative link URLs that cannot be resolved
  because no site URL is configured. Details:
  [Rules](https://casoon.github.io/astro-site-files/docs/guides/audit/#rules).

### Fixed

- **llms.txt:** relative link URLs are resolved against `site` + `base` (`sitemap.siteUrl` wins over
  `site`, as for the sitemap), so `/lohnmosterei/` is written as
  `https://example.com/lohnmosterei/`. Absolute URLs, `mailto:`/`tel:` and protocol-relative links
  stay as given. Details:
  [llms.txt](https://casoon.github.io/astro-site-files/docs/configuration/llms-txt/).

## [0.6.0] - 2026-10-24

### Added

- **Robots:** the bot registry grows from 25 to 64 crawlers, covering those that appeared since the
  last update — among them `Claude-User`, `Claude-SearchBot` and the `MistralAI-*` family.
  `REGISTRY_VERSION` is now `2026-10-24`. Details:
  [Bot registry](https://casoon.github.io/astro-site-files/docs/configuration/robots-txt/#bot-registry).

### Fixed

- **Robots:** `preset: 'lockdown'` now emits `Disallow: /` in the global `User-agent: *` group. That
  group was left empty, so per [RFC 9309](https://www.rfc-editor.org/rfc/rfc9309) every crawler
  missing from the registry fell back to it and was free to crawl.
- **Robots:** `citationFriendly` and `blockTraining` derive their training rules from the registry's
  categories instead of a hand-maintained list of bot ids, which had not grown with the registry.
  Details: [Presets](https://casoon.github.io/astro-site-files/docs/configuration/robots-txt/#presets).
- **Robots:** the `Sitemap:` line falls back to `sitemap.siteUrl` when Astro's `site` is unset —
  previously no `Sitemap:` line was written at all. With both set, `site` still wins. Details:
  [Site URL and base path](https://casoon.github.io/astro-site-files/docs/guides/site-url-and-base/).

## [0.5.0] - 2026-09-09

### Added

- **Audit:** rules `security/expired`, `security/invalid-expires` and `security/contact-not-a-uri`
  for [RFC 9116](https://www.rfc-editor.org/rfc/rfc9116) conformance. Details:
  [Rules](https://casoon.github.io/astro-site-files/docs/guides/audit/#rules).
- **RSS:** `rss` is a top-level option and is written independently of the sitemap, including with
  `sitemap: false`. Details: [RSS feed](https://casoon.github.io/astro-site-files/docs/configuration/rss/#options).
- **RSS:** per-item `guid` and `guidIsPermaLink` for feeds keyed by UUID or URN.
- **Sitemap:** `sitemap.localeAgnosticRules` and a per-rule `allLocales` flag, so a single
  `priority` or `changefreq` rule can cover every translation — or opt back out to target one
  locale. Details: [Built-in priority and changefreq](https://casoon.github.io/astro-site-files/docs/configuration/sitemap-xml/#built-in-priority-and-changefreq).
- **Sitemap:** `sitemap.excludeNoindex` to keep `noindex` pages in the sitemap.

### Changed

- **Robots:** a crawler with its own group now also receives the global `allow` / `disallow` /
  `crawlDelay` rules, since per [RFC 9309](https://www.rfc-editor.org/rfc/rfc9309) a bot obeys only
  its most specific matching group. Details:
  [Global rules inside bot groups](https://casoon.github.io/astro-site-files/docs/configuration/robots-txt/#global-rules-inside-bot-groups).
- **Robots:** the `Sitemap:` line points at the file that was actually written —
  `sitemap-index.xml` in index mode, or `output.filename`.
- **Sitemap:** the built-in exclusions no longer drop paths under `/api/`, `/landing/` and
  `/drafts/`; they guessed at content rather than structure and ran before `exclude` / `filter`,
  so no configuration could bring such a page back.
- **Sitemap:** paths dropped by a built-in rule or by meta-refresh redirect detection are logged
  instead of disappearing silently.
- **Sitemap:** pages carrying `<meta name="robots" content="noindex">` are dropped, since Search
  Console reports submitted `noindex` URLs as errors. Opt out with `sitemap.excludeNoindex: false`.
- **Sitemap:** `sitemap.i18n` defaults to Astro's own `i18n` config, so hreflang alternates and an
  `x-default` link appear on multilingual sites that never configured `sitemap.i18n`. Details:
  [Multilingual sites](https://casoon.github.io/astro-site-files/docs/configuration/sitemap-xml/#multilingual-sites).
- **Sitemap:** built-in priority and changefreq defaults ignore locale prefixes: `/de/` is scored
  like `/`, and `/de/blog/x/` like `/blog/x/`.
- **Sitemap:** each page's HTML is opened and read once instead of twice, with bounded concurrency
  rather than strictly sequentially. Noticeable on sites with thousands of pages.
- **npm:** `peerDependencies: { astro: ">=6.0.0" }` added — `peerDependenciesMeta` had no effect
  without it.
- **npm:** `npm ci` works again; the lockfile carried a stale nested `@emnapi/wasi-threads`.
- **Contributors:** devDependencies on latest — TypeScript 7, vitest 5 and `@types/node` 26.5,
  which resolves all four known dev-dependency advisories. TypeScript 7 no longer auto-includes
  `@types/*`, hence the explicit `"types": ["node"]` in `tsconfig.json`.

### Deprecated

- **Sitemap:** `sitemap.rss` — use the top-level `rss` option. The old placement still works and is
  read as a fallback.

### Fixed

- **RSS:** root-relative and bare item links are joined onto the site URL without dropping or
  doubling the slash.
- **RSS:** an unparseable `pubDate` omits the `<pubDate>` element instead of emitting
  `Invalid Date`, which breaks every feed validator.
- **Sitemap:** a pathname without a trailing slash no longer crashes the build with `EISDIR` when
  it maps to a directory on disk; its `index.html` is read instead.
- **Sitemap:** error-page exclusion is anchored to a whole path segment, so an article like
  `/blog/404-error-pages-guide/` stays in the sitemap.
- **Sitemap:** `data-sitemap-changefreq` and `data-sitemap-priority` are read from every JSON-LD
  block, not only the first — layouts commonly emit an `Organization` block ahead of the page's own
  `Article`.
- **Sitemap:** a configured priority of `0.55` is no longer rounded to `0.6`.

## [0.4.1] - 2026-06-01

### Added

- **Robots:** full bot registry and preset system ported from `@casoon/astro-crawler-policy`
  (`seoOnly`, `citationFriendly`, `openToAi`, `blockTraining`, `lockdown`).
- **Sitemap:** per-page `changefreq` / `priority` via `data-sitemap-*` attributes on a JSON-LD
  script tag.

### Changed

- **Sitemap:** meta-refresh redirect pages are excluded.

## [0.3.0] - 2026-05-26

### Added

- **RSS:** RSS 2.0 feed support extracted from `@casoon/astro-sitemap`, including
  `createRssRoute`.

## [0.2.0] - 2026-05-26

### Added

- **Audit:** unified audit types.
- **llms.txt:** `llms.sources`.

### Changed

- **Robots:** the robots URL is base-aware.
- **Sitemap:** entries are deduplicated and XML is escaped.
- **npm:** Node.js ≥ 22.12.0 required.

[Unreleased]: https://github.com/casoon/astro-site-files/compare/v0.7.2...HEAD
[0.7.2]: https://github.com/casoon/astro-site-files/releases/tag/v0.7.2
[0.7.1]: https://github.com/casoon/astro-site-files/releases/tag/v0.7.1
[0.7.0]: https://github.com/casoon/astro-site-files/releases/tag/v0.7.0
[0.6.0]: https://github.com/casoon/astro-site-files/releases/tag/v0.6.0
[0.5.0]: https://github.com/casoon/astro-site-files/releases/tag/v0.5.0
[0.4.1]: https://github.com/casoon/astro-site-files/releases/tag/v0.4.1
[0.3.0]: https://github.com/casoon/astro-site-files/releases/tag/v0.3.0
[0.2.0]: https://github.com/casoon/astro-site-files/releases/tag/v0.2.0
