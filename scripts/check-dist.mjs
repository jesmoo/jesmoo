// Post-build gate: fails on confidentiality leaks, inline code the CSP would block,
// and inline <script>/<style> blocks whose hash is missing from the page's CSP meta.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const dist = join(root, 'dist');
const denylistPath = join(root, '.design-plans/astro-site/denylist.txt');
const errors = [];
const warnings = [];

const walk = (dir) => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : [join(dir, f)]));
const files = walk(dist).filter((f) => /\.(html|xml|txt|json|webmanifest)$/.test(f));
const content = existsSync(join(root, 'src/content')) ? walk(join(root, 'src/content')) : [];

// 1. Confidentiality denylist (git-ignored, local only).
if (existsSync(denylistPath)) {
  const terms = readFileSync(denylistPath, 'utf8').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
  for (const file of [...files, ...content]) {
    const text = readFileSync(file, 'utf8');
    for (const raw of terms) {
      const warn = raw.startsWith('~');
      const term = warn ? raw.slice(1) : raw;
      const re = new RegExp(warn ? `\\b${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b` : term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
      const hits = text.match(re);
      if (hits) (warn ? warnings : errors).push(`${warn ? 'WARN' : 'LEAK'} "${term}" ×${hits.length} in ${relative(root, file)}`);
    }
  }
} else {
  warnings.push('No denylist found: confidentiality check skipped.');
}

// 2. CSP: inline handlers, style attributes, and unhashed inline blocks.
const sha = (s) => `'sha256-${createHash('sha256').update(s).digest('base64')}'`;
for (const file of files.filter((f) => f.endsWith('.html'))) {
  const html = readFileSync(file, 'utf8');
  const rel = relative(root, file);
  const meta = html.match(/<meta http-equiv="content-security-policy" content="([^"]+)"/i)?.[1] ?? '';
  if (!meta) errors.push(`CSP meta missing in ${rel}`);
  if (/\son[a-z]+="/i.test(html)) errors.push(`Inline event handler in ${rel}`);
  if (/\sstyle="/i.test(html)) errors.push(`Inline style attribute in ${rel}`);
  if (/href="javascript:/i.test(html)) errors.push(`javascript: URL in ${rel}`);
  for (const [, attrs, body] of html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/gi)) {
    if (/\ssrc=/.test(attrs) || /type="application\/ld\+json"/.test(attrs)) continue;
    if (!meta.includes(sha(body))) errors.push(`Inline script not in CSP hashes in ${rel}`);
  }
  for (const [, body] of html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)) {
    if (!meta.includes(sha(body))) errors.push(`Inline style not in CSP hashes in ${rel}`);
  }
}

for (const w of [...new Set(warnings)]) console.warn(w);
if (errors.length) {
  for (const e of [...new Set(errors)]) console.error(e);
  console.error(`\ncheck-dist: ${errors.length} problem(s).`);
  process.exit(1);
}
console.log(`check-dist: ${files.length} files clean.`);
