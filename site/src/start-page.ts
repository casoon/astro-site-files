// Shared data of the English and German start page: figures read from the package source and the
// preset matrix rendered with the package itself, so neither language version can drift.
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { defaultRegistry, renderRobotsTxt, type Preset } from '@casoon/astro-site-files';
import { parseChangelog } from '@casoon/pages-theme/lib/changelog';
import pages from 'virtual:casoon-pages/config';

// Skip "Unreleased": it has no version to show as "New in v…" yet.
export const latestRelease = pages.changelog
  ? parseChangelog(await readFile(pages.changelog, 'utf8')).find(
      (r) => r.version.toLowerCase() !== 'unreleased'
    )
  : undefined;

// ── Figures from the package source, so they cannot drift from the release ──────────────────
const repoRoot = resolve(process.cwd(), '..');
const source = (path: string) => readFile(join(repoRoot, path), 'utf8');

const manifest = JSON.parse(await source('package.json'));
export const runtimeDependencies = Object.keys(manifest.dependencies ?? {}).length;
// Every file the integration can write; each name must appear where it is written.
const writerSource = (await source('src/integration.ts')) + (await source('src/sitemap/build.ts'));
export const fileNames = ['robots.txt', 'sitemap.xml', 'llms.txt', 'llms-full.txt', 'rss.xml', 'security.txt', 'humans.txt'];
for (const name of fileNames) {
  if (!writerSource.includes(`'${name}'`)) throw new Error(`${name} is not written by the integration`);
}
export const auditRules = new Set(
  [await source('src/audit.ts'), await source('src/sitemap/audit.ts')].flatMap((code) =>
    [...code.matchAll(/rule: '([a-z]+\/[a-z-]+)'/g)].map((m) => m[1])
  )
).size;
if (!auditRules) throw new Error('src/audit.ts: no audit rules found');
export const botCount = defaultRegistry.length;

// ── Preset matrix, rendered with the package itself ──────────────────────────────────────────
// Each row names real crawlers; every cell is read from the robots.txt the preset produces.
// A row whose crawlers end up with different verdicts fails the build instead of guessing.
export const presets = ['seoOnly', 'blockTraining', 'citationFriendly', 'openToAi'] as const satisfies readonly Preset[];
export type MatrixPreset = (typeof presets)[number];
export type CrawlerGroup = 'search' | 'aiSearch' | 'mixed' | 'training' | 'unverified' | 'archives';
const crawlerRows: { group: CrawlerGroup; bots: string[] }[] = [
  { group: 'search', bots: ['Googlebot', 'Bingbot'] },
  { group: 'aiSearch', bots: ['OAI-SearchBot', 'ChatGPT-User', 'Claude-SearchBot', 'PerplexityBot'] },
  { group: 'mixed', bots: ['Google-Extended', 'meta-externalagent'] },
  { group: 'training', bots: ['GPTBot', 'ClaudeBot', 'CCBot', 'Applebot-Extended'] },
  { group: 'unverified', bots: ['Diffbot', 'FirecrawlAgent'] },
  { group: 'archives', bots: ['ia_archiver', 'archive.org_bot'] },
];

/** The verdict robots.txt gives one crawler: its own group, else `User-agent: *`. */
function allows(robots: string, userAgent: string): boolean {
  const groups = robots.split('\n\n').map((block) => block.split('\n'));
  const own = groups.find((lines) => lines.includes(`User-agent: ${userAgent}`));
  const group = own ?? groups.find((lines) => lines.includes('User-agent: *'));
  if (!group) throw new Error(`robots.txt has no group for ${userAgent} and no global group`);
  return !group.includes('Disallow: /');
}

const known = new Set(defaultRegistry.flatMap((bot) => bot.userAgents));

/** Columns of the preset matrix with the page's own label per preset. */
export function presetColumns(labels: Record<MatrixPreset, string>) {
  return presets.map((preset) => ({ title: preset, label: labels[preset] }));
}

/** Rows of the preset matrix with the page's own labels for crawler groups and verdicts. */
export function presetRows(
  topics: Record<CrawlerGroup, string>,
  verdict: { allowed: string; blocked: string }
) {
  return crawlerRows.map(({ group, bots }) => {
    for (const bot of bots) if (!known.has(bot)) throw new Error(`${bot} is not in the bot registry`);
    return {
      topic: `${topics[group]} (${bots.join(', ')})`,
      cells: presets.map((preset) => {
        const robots = renderRobotsTxt({ preset });
        const verdicts = new Set(bots.map((bot) => allows(robots, bot)));
        if (verdicts.size !== 1) throw new Error(`${preset}: "${group}" crawlers get different verdicts`);
        return verdicts.has(true) ? `**${verdict.allowed}**` : verdict.blocked;
      }),
    };
  });
}

// Every file this site's own build wrote, in the order the documentation introduces them.
export const generated = [
  { id: 'robots', name: 'robots.txt', path: 'dist/robots.txt' },
  { id: 'llms', name: 'llms.txt', path: 'dist/llms.txt' },
  { id: 'sitemap', name: 'sitemap.xml', path: 'dist/sitemap.xml' },
  { id: 'security', name: 'security.txt', path: 'dist/.well-known/security.txt' },
  { id: 'humans', name: 'humans.txt', path: 'dist/humans.txt' },
];

// Code samples, identical in both languages.
export const config = `import { defineConfig } from 'astro/config'
import siteFiles from '@casoon/astro-site-files'

export default defineConfig({
  site: 'https://example.com',
  integrations: [
    siteFiles({
      robots: { preset: 'citationFriendly' },
      llms: { title: 'Example', description: 'An example website.' },
      security: { contact: 'mailto:security@example.com', expires: '2027-03-01T00:00:00.000Z' },
      humans: { team: [{ name: 'Alice', role: 'Development' }] },
    }),
  ],
})`;

// The hero shows the options object alone; the quickstart below has the whole file.
export const heroConfig = `siteFiles({
  robots: { preset: 'citationFriendly' },
  sitemap: {},
  llms: { title: 'Example', description: 'A demo.' },
  security: { contact: 'mailto:sec@example.com' },
  humans: { team: [{ name: 'Alice' }] },
})`;
