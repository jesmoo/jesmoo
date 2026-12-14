// @ts-check
import { defineConfig, fontProviders } from 'astro/config';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

/** The pre-paint theme script is inline (no flash), so its hash goes into the CSP. */
const themeInit = readFileSync(new URL('./src/scripts/theme-init.js', import.meta.url), 'utf8');
const themeInitHash = /** @type {`sha256-${string}`} */ (`sha256-${createHash('sha256').update(themeInit).digest('base64')}`);

/**
 * @param {string} name
 * @param {string} cssVariable
 * @param {[number, ...number[]]} weights
 * @param {['normal' | 'italic', ...('normal' | 'italic')[]]} styles
 */
const font = (name, cssVariable, weights, styles = ['normal']) => ({
  provider: fontProviders.fontsource(),
  name,
  cssVariable,
  weights,
  styles,
  // Latin covers English and Spanish (á é í ó ú ñ ¿ ¡); latin-ext only added weight.
  subsets: /** @type {[string, ...string[]]} */ (['latin']),
  fallbacks: cssVariable === '--ff-mono' ? ['ui-monospace', 'monospace'] : ['ui-sans-serif', 'system-ui', 'sans-serif'],
});

/** "Ledger": Fraunces for display, Geist for text, JetBrains Mono for code. */
const fonts = [
  font('Fraunces', '--ff-display', [400, 500]),
  font('Geist', '--ff-sans', [400, 500, 600]),
  font('JetBrains Mono', '--ff-mono', [400]),
];

export default defineConfig({
  site: 'https://jesmoo.com',
  trailingSlash: 'always',
  build: { format: 'directory', inlineStylesheets: 'never' },
  prefetch: { prefetchAll: true, defaultStrategy: 'hover' },
  i18n: {
    defaultLocale: 'en',
    locales: ['en', 'es'],
    routing: { prefixDefaultLocale: false },
  },
  markdown: { syntaxHighlight: 'prism' },
  fonts,
  security: {
    csp: {
      directives: [
        "default-src 'self'",
        "img-src 'self' data:",
        "font-src 'self'",
        "connect-src 'self' https://cloudflareinsights.com",
        "manifest-src 'self'",
        "base-uri 'self'",
        "form-action 'self'",
        "object-src 'none'",
      ],
      scriptDirective: { resources: ["'self'", 'https://static.cloudflareinsights.com'], hashes: [themeInitHash] },
      styleDirective: { resources: ["'self'"] },
    },
  },
  integrations: [
    mdx(),
    sitemap({
      i18n: { defaultLocale: 'en', locales: { en: 'en', es: 'es' } },
      filter: (page) => !page.includes('/404') && !page.includes('/cv/print/'),
    }),
  ],
  vite: {
    plugins: [tailwindcss()],
  },
});
