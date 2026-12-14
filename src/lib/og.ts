import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';

const require = createRequire(import.meta.url);
const file = (pkg: string, name: string) => readFileSync(require.resolve(`@fontsource/${pkg}/files/${name}`));

const fonts = [
  { name: 'Fraunces', data: file('fraunces', 'fraunces-latin-500-normal.woff'), weight: 500 as const, style: 'normal' as const },
  { name: 'Fraunces', data: file('fraunces', 'fraunces-latin-ext-500-normal.woff'), weight: 500 as const, style: 'normal' as const },
  { name: 'Geist', data: file('geist', 'geist-latin-400-normal.woff'), weight: 400 as const, style: 'normal' as const },
  { name: 'Geist', data: file('geist', 'geist-latin-500-normal.woff'), weight: 500 as const, style: 'normal' as const },
];

/** "Ledger" light tokens; the card is always light so it reads well in every feed. */
const C = { bg: '#faf8f3', text: '#1b1a17', muted: '#5c5850', border: '#d9d4c7', accent: '#b4400f' };

type Node = { type: string; props: Record<string, unknown> & { children?: Node | Node[] | string } };
const h = (type: string, style: Record<string, unknown>, children?: Node['props']['children']): Node => ({
  type,
  props: { style, children },
});

export async function renderCard({ title, kicker, subtitle }: { title: string; kicker: string; subtitle?: string }) {
  const size = title.length > 70 ? 54 : title.length > 44 ? 62 : 72;
  const tree = h(
    'div',
    {
      width: 1200,
      height: 630,
      boxSizing: 'border-box',
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'space-between',
      backgroundColor: C.bg,
      padding: '64px 76px',
      fontFamily: 'Geist',
    },
    [
      h('div', { display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 28, color: C.text }, [
        h('div', { fontFamily: 'Fraunces', fontWeight: 500 }, 'Jesús Moo'),
        h('div', { color: C.accent, fontWeight: 500, fontSize: 24 }, kicker),
      ]),
      h('div', { display: 'flex', flexDirection: 'column' }, [
        h(
          'div',
          { fontFamily: 'Fraunces', fontWeight: 500, fontSize: size, lineHeight: 1.08, letterSpacing: '-0.02em', color: C.text, maxWidth: 1000 },
          title,
        ),
        ...(subtitle ? [h('div', { marginTop: 24, fontSize: 28, lineHeight: 1.35, color: C.muted, maxWidth: 960 }, subtitle)] : []),
      ]),
      h(
        'div',
        { display: 'flex', justifyContent: 'space-between', borderTop: `2px solid ${C.border}`, paddingTop: 24, fontSize: 24, color: C.muted },
        [h('div', {}, 'jesmoo.com'), h('div', {}, 'Full-stack · Backend · Guadalajara, MX')],
      ),
    ],
  );
  // satori accepts this plain element tree; its types expect React nodes.
  const svg = await satori(tree as unknown as Parameters<typeof satori>[0], { width: 1200, height: 630, fonts });
  return new Resvg(svg, { fitTo: { mode: 'width', value: 1200 } }).render().asPng();
}
