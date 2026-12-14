// Generates public/favicon.svg, favicon.ico, apple-touch-icon.png and the manifest icons
// from one monogram, with the glyph converted to paths (no font needed at runtime).
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';

const require = createRequire(import.meta.url);
const fraunces = readFileSync(require.resolve('@fontsource/fraunces/files/fraunces-latin-600-normal.woff'));
const out = (f) => new URL(`../public/${f}`, import.meta.url);

const tree = {
  type: 'div',
  props: {
    style: { width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: '#b4400f', borderRadius: 14 },
    children: { type: 'div', props: { style: { fontFamily: 'Fraunces', fontWeight: 600, fontSize: 46, color: '#faf8f3', marginTop: -4 }, children: 'J' } },
  },
};
const svg = await satori(tree, { width: 64, height: 64, fonts: [{ name: 'Fraunces', data: fraunces, weight: 600, style: 'normal' }] });
writeFileSync(out('favicon.svg'), svg);

const png = (size) => new Resvg(svg, { fitTo: { mode: 'width', value: size } }).render().asPng();
writeFileSync(out('apple-touch-icon.png'), png(180));
writeFileSync(out('icon-192.png'), png(192));
writeFileSync(out('icon-512.png'), png(512));

// favicon.ico: an ICO container holding one 32x32 PNG.
const p32 = png(32);
const ico = Buffer.alloc(6 + 16 + p32.length);
ico.writeUInt16LE(0, 0); ico.writeUInt16LE(1, 2); ico.writeUInt16LE(1, 4);
ico.writeUInt8(32, 6); ico.writeUInt8(32, 7); ico.writeUInt8(0, 8); ico.writeUInt8(0, 9);
ico.writeUInt16LE(1, 10); ico.writeUInt16LE(32, 12); ico.writeUInt32LE(p32.length, 14); ico.writeUInt32LE(22, 18);
p32.copy(ico, 22);
writeFileSync(out('favicon.ico'), ico);
console.log('icons written');
