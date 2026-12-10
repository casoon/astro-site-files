// @ts-check
import siteFiles from '@casoon/astro-site-files';
import casoonPages from '@casoon/pages-theme';
import { defineConfig } from 'astro/config';
import inlineGeneratedFiles from './src/inline-generated-files.ts';
import { siteFilesOptions } from './src/site-files.ts';

// Project page: https://casoon.github.io/astro-site-files/. `site` is the host only: Astro and
// astro-site-files both append `base`, so repeating the path in `site` would double it.
export default defineConfig({
  site: 'https://casoon.github.io',
  base: '/astro-site-files/',
  integrations: [
    // Dogfooding: this site's own robots.txt, llms.txt, sitemap.xml, security.txt and humans.txt.
    // Listed before casoonPages(), because build hooks run in this order and the theme writes a
    // sitemap.xml of its own only when none exists yet.
    siteFiles(siteFilesOptions),
    casoonPages({
      name: 'astro-site-files',
      description:
        'Astro integration that generates robots.txt, llms.txt, sitemap.xml, security.txt and humans.txt at build time from typed configuration.',
      repo: 'casoon/astro-site-files',
      tagline: 'Site meta files at build time',
      // version comes from ../package.json; the theme reads it when the option is left out.
      license: 'MIT',
      casoon: { path: '/astro-entwicklung-rostock/', label: 'Astro-Entwicklung' },
      packages: [{ label: 'npm', href: 'https://www.npmjs.com/package/@casoon/astro-site-files' }],
      docsGroups: {
        'getting-started': 'Getting started',
        configuration: 'Configuration',
        guides: 'Guides',
        reference: 'Reference',
      },
    }),
    // Must follow siteFiles(): copies the files it wrote into the showcase pages.
    inlineGeneratedFiles(),
  ],
});
