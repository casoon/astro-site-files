---
layout: ../../layouts/PageDe.astro
title: Einrichtung und Verwendung
description: Wie @casoon/astro-site-files installiert, konfiguriert und im Build verwendet wird. Die vollständige Referenz aller Optionen steht in der englischen Dokumentation.
---

**Inhalt:** [Was die Integration macht](#was-die-integration-macht) ·
[Installation](#installation) · [Einrichtung in drei Schritten](#einrichtung-in-drei-schritten) ·
[robots.txt](#robotstxt) · [sitemap.xml](#sitemapxml) · [llms.txt](#llmstxt-und-llms-fulltxt) ·
[RSS-Feed](#rss-feed) · [security.txt](#securitytxt) · [humans.txt](#humanstxt) ·
[Prüfungen im Build-Log](#prüfungen-im-build-log) ·
[Unterverzeichnis und GitHub Pages](#unterverzeichnis-und-github-pages) ·
[Umstieg von den Vorgängerpaketen](#umstieg-von-den-vorgängerpaketen) ·
[Häufige Fehler](#häufige-fehler)

## Was die Integration macht

`@casoon/astro-site-files` ist eine Astro-Integration. Wenn `astro build` alle Seiten gebaut
hat, schreibt sie die Metadateien der Website in die Build-Ausgabe, jede aus einem eigenen,
typisierten Optionsobjekt:

| Datei | Option | Standard | Wofür |
| --- | --- | --- | --- |
| `robots.txt` | `robots` | an | Regeln für Suchmaschinen und KI-Crawler |
| `sitemap.xml` | `sitemap` | an | Liste aller gebauten Seiten für Suchmaschinen |
| `llms.txt` | `llms` | aus, braucht `title` | Kurzbeschreibung der Website für Sprachmodelle |
| `llms-full.txt` | `llms.full` | aus | Volltext ausgewählter Seiten für Sprachmodelle |
| `rss.xml` | `rss` | aus | RSS-2.0-Feed der Beiträge |
| `.well-known/security.txt` | `security` | aus, braucht `contact` | Kontakt für Sicherheitsmeldungen nach RFC 9116 |
| `humans.txt` | `humans` | aus | Team und eingesetzte Technik |

Die Dateien entstehen im Astro-Hook `astro:build:done`, also erst, wenn die Seiten fertig
sind. Deshalb enthält die Sitemap genau die Seiten, die gebaut wurden, und die robots.txt
verweist auf die Sitemap-Datei, die tatsächlich geschrieben wurde. Auf dem Server läuft
nichts; das Paket hat keine Laufzeit-Abhängigkeiten.

## Installation

```sh
npm install @casoon/astro-site-files
```

oder

```sh
pnpm add @casoon/astro-site-files
```

| Voraussetzung | Mindestversion |
| --- | --- |
| Node.js | 22.12.0 |
| Astro | 6.0.0 (Astro 7 eingeschlossen) |

Das Paket ist reines ESM und bringt seine TypeScript-Typen mit. Neben dem Haupteinstieg gibt es
den Unterpfad `@casoon/astro-site-files/rss` für einen Feed aus einer API-Route.

## Einrichtung in drei Schritten

### 1. `site` in der Astro-Konfiguration setzen

Alle absoluten URLs in den erzeugten Dateien kommen aus der Astro-Option `site`: die
`Sitemap:`-Zeile in der robots.txt, jedes `<loc>` in der Sitemap, die Links im RSS-Feed und die
Links in der llms.txt. Ohne `site` bleiben diese Angaben relativ, und das Build-Log warnt davor.

`site` ist nur der Host, zum Beispiel `https://example.com`. Ein Unterpfad gehört in `base`;
die Integration hängt `base` selbst an (siehe
[Unterverzeichnis und GitHub Pages](#unterverzeichnis-und-github-pages)).

### 2. Integration eintragen

```ts
// astro.config.ts
import { defineConfig } from 'astro/config'
import siteFiles from '@casoon/astro-site-files'

export default defineConfig({
  site: 'https://example.com',
  integrations: [
    siteFiles({
      robots: { preset: 'citationFriendly', disallow: ['/admin/'] },
      llms: { title: 'Beispiel GmbH', description: 'Kurzbeschreibung der Website.' },
      security: {
        contact: 'mailto:security@example.com',
        expires: new Date(Date.now() + 180 * 24 * 60 * 60 * 1000),
      },
      humans: { team: [{ name: 'Alice', role: 'Entwicklung' }] },
    }),
  ],
})
```

`siteFiles()` ohne Optionen schreibt bereits `robots.txt` (alle Crawler erlaubt, mit
Sitemap-Verweis) und `sitemap.xml`. Die übrigen Dateien entstehen erst, wenn ihre Option gesetzt
ist. `robots: false` oder `sitemap: false` schaltet eine Standarddatei ab.

### 3. Bauen

```sh
npx astro build
```

Die Integration meldet jede Datei im Build-Log. Aus dem Build dieser Seite, ohne die
Hinweise der Prüfungen:

```text
[@casoon/astro-site-files] sitemap: 1 path(s) excluded by built-in rules: /404/
[@casoon/astro-site-files] sitemap.xml generated (24 URLs)
[@casoon/astro-site-files] robots.txt generated
[@casoon/astro-site-files] llms.txt generated
[@casoon/astro-site-files] llms-full.txt generated (13 pages)
[@casoon/astro-site-files] .well-known/security.txt generated
[@casoon/astro-site-files] humans.txt generated
```

Die Dateien liegen danach in `dist/`. Hinweise der [Prüfungen](#prüfungen-im-build-log) stehen
im selben Log. Die Dateien, die der Build dieser Seite erzeugt hat, zeigt die
[Beispielseite](../../showcase/) neben der Konfiguration, aus der sie entstanden sind.

### Konfiguration in einem eigenen Modul

Jede Option hat einen exportierten Typ. Die Konfiguration kann deshalb in einer eigenen,
typgeprüften Datei liegen:

```ts
// src/site-files.ts
import type { SiteFilesOptions } from '@casoon/astro-site-files'

export const siteFilesOptions: SiteFilesOptions = {
  robots: { preset: 'citationFriendly' },
}
```

```js
// astro.config.mjs
import siteFiles from '@casoon/astro-site-files'
import { siteFilesOptions } from './src/site-files.ts'

export default defineConfig({
  site: 'https://example.com',
  integrations: [siteFiles(siteFilesOptions)],
})
```

## robots.txt

Die robots.txt sagt Crawlern, welche Pfade sie lesen dürfen. Statt jeden Bot einzeln
einzutragen, wählt man ein **Preset**; die Integration schreibt daraus eine Regel für jeden Crawler
in ihrer Bot-Registry.

| Preset | Suchmaschinen | KI-Suche | Antworten und Training | Nur Training | Webarchive |
| --- | --- | --- | --- | --- | --- |
| `seoOnly` | erlaubt | gesperrt | gesperrt | gesperrt | gesperrt |
| `blockTraining` | erlaubt | erlaubt | gesperrt | gesperrt | gesperrt |
| `citationFriendly` | erlaubt | erlaubt | erlaubt | gesperrt | erlaubt |
| `openToAi` | erlaubt | erlaubt | erlaubt | erlaubt | erlaubt |
| `lockdown` | gesperrt | gesperrt | gesperrt | gesperrt | gesperrt |

Beispiele je Spalte: Suchmaschinen sind `Googlebot` und `Bingbot`. KI-Suche und Live-Antworten
kommen von `OAI-SearchBot`, `ChatGPT-User`, `Claude-SearchBot` und `PerplexityBot`. Antworten und
Training unter einem Token: `Google-Extended` und `meta-externalagent`. Nur Training: `GPTBot`,
`ClaudeBot`, `CCBot` und `Applebot-Extended`. Webarchive: `ia_archiver` und `archive.org_bot`.

Welches Preset zu welchem Ziel passt:

- **In KI-Antworten zitiert werden, aber nicht ins Training:** `citationFriendly`. Crawler, die
  Fragen beantworten oder einen KI-Suchindex aufbauen, sind erlaubt; Crawler, die nur
  Trainingsdaten sammeln, sind gesperrt.
- **Möglichst sichtbar, auch im allgemeinen Wissen der Modelle:** `openToAi`, meist zusammen mit
  `groups: { unknownAi: 'disallow' }`, damit Crawler ohne veröffentlichte Crawler-Richtlinie
  draußen bleiben.
- **Kein Training, unter keinem Token:** `blockTraining`. Das sperrt auch die Tokens mit
  doppeltem Zweck, die Gemini-App und Meta AI können die Seite dann auch für Antworten nicht
  lesen.
- **Nur Suchmaschinen:** `seoOnly`.
- **Testumgebung:** `lockdown` sperrt alles, auch Suchmaschinen.

`Google-Extended` entscheidet, ob die Gemini-App die Seite zitieren darf. Die Google-Suche und
die AI Overviews folgen dagegen dem `Googlebot`, nicht diesen Regeln.

### Presets anpassen

Einzelne Bots (`bots`) und ganze Gruppen (`groups`) lassen sich über jedes Preset legen. Es gilt:
`bots` vor `groups` vor Preset.

```ts
siteFiles({
  robots: {
    preset: 'citationFriendly',
    disallow: ['/admin/', '/intern/'],
    groups: { seoScanners: 'disallow' },
    bots: { CCBot: 'disallow' },
  },
})
```

Die Gruppen heißen `searchEngines`, `verifiedAi`, `unknownAi`, `seoScanners` und `archives`; die
Werte sind `'allow'`, `'disallow'` und `'inherit'` (kein eigener Block, es gilt
`User-agent: *`). Die Regeln aus `disallow`, `allow`, `crawlDelay` und `contentSignal` wiederholt die
Integration in jedem erlaubten Bot-Block, weil ein Crawler nur die für ihn spezifischste Gruppe liest
(RFC 9309). Eigene Bots kommen über `extraBots` dazu, frei formulierte Blöcke über `agents`.
Ein `agents`-Block mit `Disallow: /` ersetzt den erzeugten Erlaubt-Block dieses Bots.

### Testumgebung sperren

Die Konfiguration ist normales JavaScript, das Preset kann also von der Umgebung abhängen:

```ts
const isProduction = process.env.DEPLOY_ENV === 'production'

siteFiles({
  robots: { preset: isProduction ? 'citationFriendly' : 'lockdown' },
})
```

`DEPLOY_ENV` ist eine selbst gesetzte Variable; das Paket liest keine Umgebungsvariablen.

### Content-Signal

`contentSignal` schreibt zusätzlich eine `Content-Signal`-Zeile in den Block `User-agent: *` und in
jeden erlaubten Bot-Block, etwa `{ search: 'yes', aiInput: 'yes', aiTrain: 'no' }`. Die Angabe
stammt aus einem Entwurf (IETF aipref), ist kein Standard und wird von vielen Crawlern ignoriert; sie ist deshalb
standardmäßig aus.

Eine robots.txt ist eine Bitte, keine Zugangssperre. Crawler, die sie ignorieren oder sich nicht
als Bot zu erkennen geben, hält sie nicht auf. Dafür braucht es Infrastruktur wie Rate-Limiting,
Bot-Erkennung oder eine Anmeldung.

Mehr dazu (englisch): [robots.txt](../../docs/configuration/robots-txt/),
[KI-Crawler, Zitate und Training](../../docs/guides/ai-crawlers/).

## sitemap.xml

Die Sitemap ist standardmäßig an. Ihre Einträge kommen aus den Seiten, die Astro beim Build
gemeldet hat, einschließlich der i18n-Fallback-Routen; eine Routenliste von Hand gibt es nicht.
Jede Seite wird einmal geöffnet und geprüft:

- **Weiterleitungen** (`<meta http-equiv="refresh">` im `<head>`) bleiben draußen.
- **Seiten mit `noindex`** bleiben draußen, außer bei `excludeNoindex: false`.
- **Seiten, deren Canonical auf eine andere URL zeigt**, bleiben draußen, außer bei
  `excludeNonCanonical: false`.
- **`<lastmod>`** steht nur, wenn die Seite selbst ein Änderungsdatum angibt
  (`article:modified_time`, `og:updated_time` oder `dateModified` im JSON-LD). Das Build-Datum
  wird nie eingesetzt.

Immer ausgeschlossen sind `/404`, `/500`, Pfade mit `/_` am Anfang und die erzeugten Dateien
selbst. Das Build-Log nennt jeden ausgeschlossenen Pfad.

```ts
siteFiles({
  sitemap: {
    exclude: ['/drafts/'],
    priority: [{ pattern: '/blog/', priority: 0.9 }],
    sources: [async () => [{ loc: '/landing/fruehling/', lastmod: '2026-09-01' }]],
  },
})
```

| Option | Wirkung |
| --- | --- |
| `exclude`, `filter` | Gefundene Seiten per Pfadpräfix, RegExp oder Funktion ausschließen |
| `sources` | Zusätzliche Einträge, etwa Seiten außerhalb von Astro |
| `priority`, `changefreq` | Regeln nach Pfad; die erste passende gilt |
| `includeDeprecatedTags` | `false` lässt `<changefreq>` und `<priority>` weg, die Google ignoriert |
| `output.mode` | `'index'` schreibt einen Sitemap-Index; ab 50.000 URLs geschieht das automatisch |
| `serialize` | Jeden fertigen Eintrag umformen oder verwerfen |

**Mehrsprachige Websites:** Mit der `i18n`-Konfiguration von Astro bekommen Seiten, die sich nur
im Sprachpräfix unterscheiden, gegenseitige `hreflang`-Verweise und einen `x-default`-Verweis auf
die Standardsprache. Eine eigene Zuordnung ist über `sitemap.i18n` möglich.

Mehr dazu (englisch): [sitemap.xml](../../docs/configuration/sitemap-xml/).

## llms.txt und llms-full.txt

Die `llms.txt` ist eine Konvention von [llmstxt.org](https://llmstxt.org/): eine Markdown-Datei
im Wurzelverzeichnis, die sagt, worum es auf der Website geht und welche Seiten wichtig sind. Ein
Sprachmodell muss die Website dann nicht crawlen, um das herauszufinden. Hinein gehören die
Seiten, auf die man jemanden verweisen würde: Leistungen, Kontakt, Rechtliches, die wichtigsten
Artikel. Den Rest listet die Sitemap.

Mit `site: 'https://example.com'` in der Astro-Konfiguration:

```ts
siteFiles({
  llms: {
    title: 'Beispiel GmbH',
    description: 'Mosterei und Getränkehandel in Musterstadt.',
    sections: [
      {
        title: 'Leistungen',
        links: [
          { title: 'Lohnmosterei', url: '/lohnmosterei/', description: 'Ablauf und Preise' },
          { title: 'Kontakt', url: '/kontakt/' },
        ],
      },
    ],
  },
})
```

```md
# Beispiel GmbH

> Mosterei und Getränkehandel in Musterstadt.

## Leistungen

- [Lohnmosterei](https://example.com/lohnmosterei/): Ablauf und Preise
- [Kontakt](https://example.com/kontakt/)
```

Relative Links bekommen die Site-URL vorangestellt, weil die Datei für sich gelesen wird und
keine Seite hat, von der aus ein relativer Link aufgelöst werden könnte. Abschnitte aus Code
liefern die Funktionen in `sources`.

**llms-full.txt:** Mit `llms.full` entsteht eine zweite Datei mit dem vollständigen
Markdown-Text ausgewählter Seiten, etwa einer Dokumentation. Die Integration wandelt kein HTML
um; der Inhalt muss als Markdown vorliegen, typischerweise die Dateien einer Content Collection.

`getCollection()` steht im Hook `astro:build:done` nicht zur Verfügung. Funktionen in `sources`
lesen die Inhaltsdateien deshalb direkt, zum Beispiel mit `readdir` und `readFile` aus
`node:fs/promises`.

Mehr dazu (englisch): [llms.txt](../../docs/configuration/llms-txt/).

## RSS-Feed

Der Feed entsteht, wenn die Option `rss` gesetzt ist:

```ts
siteFiles({
  rss: {
    title: 'Beispiel-Blog',
    description: 'Artikel über TypeScript.',
    language: 'de',
    getItems: () => [
      { title: 'Hallo Welt', pubDate: '2026-09-01T08:00:00Z', link: '/blog/hallo-welt/' },
    ],
  },
})
```

`getItems` läuft ebenfalls in `astro:build:done`, ohne `getCollection()`. Soll der Feed aus einer
Content Collection kommen, ist eine API-Route der einfachere Weg; dort steht `getCollection()`
zur Verfügung:

```ts
// src/pages/rss.xml.ts
import { createRssRoute } from '@casoon/astro-site-files/rss'
import { getCollection } from 'astro:content'

export const GET = createRssRoute({
  title: 'Mein Blog',
  description: 'Neue Beiträge',
  getItems: async (siteUrl) => {
    const posts = await getCollection('blog', ({ data }) => !data.draft)
    return posts.map((p) => ({
      title: p.data.title,
      pubDate: p.data.date,
      link: `${siteUrl}/blog/${p.id}/`,
    }))
  },
})
```

Mehr dazu (englisch): [RSS feed](../../docs/configuration/rss/).

## security.txt

Die Datei nennt den Kontakt für Meldungen zu Sicherheitslücken und liegt unter
`/.well-known/security.txt` (RFC 9116). Sie entsteht, sobald `security.contact` gesetzt ist.

```ts
siteFiles({
  security: {
    contact: 'mailto:security@example.com',
    expires: new Date(Date.now() + 180 * 24 * 60 * 60 * 1000),
    preferredLanguages: ['de', 'en'],
    policy: 'https://example.com/sicherheit/',
  },
})
```

Scanner verwerfen eine Datei mit abgelaufenem `Expires` vollständig, und RFC 9116 empfiehlt
weniger als ein Jahr Laufzeit. Ein berechnetes Datum wie oben wandert mit jedem Build mit; ein festes muss von
Hand erneuert werden. `contact` muss eine URI sein (`mailto:`, `https:` oder `tel:`).

Mehr dazu (englisch): [security.txt](../../docs/configuration/security-txt/).

## humans.txt

Die Datei nennt die Menschen und Werkzeuge hinter der Website, im Aufbau von humanstxt.org:

```ts
siteFiles({
  humans: {
    team: [{ name: 'Alice', role: 'Entwicklung', location: 'Berlin' }],
    thanks: ['Alle, die einen Fehler gemeldet haben'],
    technology: ['Astro', 'TypeScript'],
  },
})
```

Ohne `lastUpdate` steht das Build-Datum in der Datei.

Mehr dazu (englisch): [humans.txt](../../docs/configuration/humans-txt/).

## Prüfungen im Build-Log

Nach jeder Datei prüft die Integration ihre Konfiguration und schreibt Hinweise mit Regel-ID,
Stufe (`info`, `warn`, `error`) und Lösungsvorschlag ins Build-Log. Der Build bricht dadurch nie
ab. Beispiel aus dem Build dieser Seite, deren security.txt keine Policy-Seite nennt:

```text
[@casoon/astro-site-files] [security/no-policy] security.txt has no Policy field — Add a `policy` URL pointing to your security disclosure policy. This tells researchers how you handle reports.
```

Typische Meldungen sind eine abgelaufene security.txt (`security/expired`), gesperrte
Rechtstexte wie Impressum oder Datenschutz (`robots/legal-pages-blocked`), gesperrte
Suchmaschinen (`robots/search-blocked`) und eine Sitemap ohne Site-URL (`sitemap/no-site-url`).
Einzelne Regeln lassen sich abschalten:

```ts
siteFiles({
  audit: { disable: ['security/no-policy', 'humans/no-team'] },
})
```

`audit: false` schaltet alle Hinweise ab. Die Liste aller Regeln steht in der englischen
Dokumentation: [Build-time audit](../../docs/guides/audit/).

## Unterverzeichnis und GitHub Pages

Liegt die Website unter einem Unterpfad, gehört der Host in `site` und der Pfad in `base`.
Die Integration hängt `base` selbst an; ein Pfad in beiden Optionen verdoppelt sich:

| `site` | `base` | Sitemap-URL |
| --- | --- | --- |
| `https://casoon.github.io` | `/astro-site-files/` | `https://casoon.github.io/astro-site-files/sitemap.xml` |
| `https://casoon.github.io/astro-site-files` | `/astro-site-files/` | `https://casoon.github.io/astro-site-files/astro-site-files/sitemap.xml` |

Crawler lesen die robots.txt nur unter `https://host/robots.txt` und die security.txt nur unter
`https://host/.well-known/security.txt`. Unter einem Unterpfad haben beide Dateien also keine
Wirkung; die Sitemap funktioniert dagegen überall, solange sie in der robots.txt des Hosts oder in
der Search Console eingetragen ist.

Bei GitHub Pages mit `actions/upload-pages-artifact` fehlen Verzeichnisse mit Punkt am Anfang.
Ohne `include-hidden-files: true` wird `.well-known/security.txt` nicht veröffentlicht.

Mehr dazu (englisch): [Site URL and base path](../../docs/guides/site-url-and-base/).

## Umstieg von den Vorgängerpaketen

`@casoon/astro-site-files` ersetzt `@casoon/astro-crawler-policy` (robots.txt und llms.txt) und
`@casoon/astro-sitemap` (sitemap.xml und rss.xml). Beide werden nicht mehr aktiv gepflegt. Die
Preset-Namen sind gleich geblieben; das Preset wandert unter `robots`:

```ts
// vorher
crawlerPolicy({ preset: 'citationFriendly' })

// nachher
siteFiles({ robots: { preset: 'citationFriendly' } })
```

Wer bisher `@astrojs/sitemap` verwendet, entfernt es oder setzt `sitemap: false`, sonst entstehen
zwei Sitemaps. Eine `public/robots.txt` wird von der erzeugten Datei überschrieben; eigene Regeln
gehören nach `disallow`, `allow` oder `agents`.

Mehr dazu (englisch):
[Migrating from astro-crawler-policy](../../docs/guides/migrate-from-crawler-policy/).

## Häufige Fehler

| Symptom | Ursache und Lösung |
| --- | --- |
| Sitemap enthält relative Pfade, robots.txt hat keine `Sitemap:`-Zeile | `site` fehlt in der Astro-Konfiguration |
| URLs enthalten den Unterpfad doppelt | Der Pfad steht in `site` und in `base`; nur in `base` eintragen |
| Zwei Sitemaps in `dist/` | `@astrojs/sitemap` läuft zusätzlich; eins von beiden abschalten |
| `.well-known/security.txt` fehlt auf GitHub Pages | `include-hidden-files: true` beim Upload-Schritt setzen |
| `getCollection()` funktioniert in `sources` oder `getItems` nicht | Im Hook `astro:build:done` gibt es keine Collections; Dateien direkt lesen oder den Feed als API-Route bauen |
| `llms.txt` wird nicht geschrieben | `llms: true` reicht nicht, `llms.title` ist Pflicht |

## Weiterlesen

Die vollständige Referenz ist englisch: [Dokumentation](../../docs/),
[API-Übersicht](../../docs/reference/api/), [Changelog](../../changelog/).
