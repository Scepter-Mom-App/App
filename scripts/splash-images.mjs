// Makes the still startup images iOS shows before the home-screen app loads (Barbara, 2026-12-07):
// plain paper (day) and plain night colour, no wordmark, so they flow straight into the splash animation.
// Writes public/splash/*.png and the <link> tags in index.html between STARTUP:START and STARTUP:END.
// Run: node scripts/splash-images.mjs
import { mkdirSync, readFileSync, writeFileSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';

const ROOT = join(import.meta.dirname, '..');
const OUT = join(ROOT, 'public', 'splash');

// Portrait CSS size and pixel ratio of current iPhones and iPads.
const DEVICES = [
  // iPhone
  [440, 956, 3], [402, 874, 3], [430, 932, 3], [393, 852, 3], [428, 926, 3], [390, 844, 3],
  [375, 812, 3], [414, 896, 3], [414, 896, 2], [414, 736, 3], [375, 667, 2], [320, 568, 2],
  // iPad
  [1032, 1376, 2], [1024, 1366, 2], [834, 1210, 2], [834, 1194, 2], [820, 1180, 2], [834, 1112, 2],
  [810, 1080, 2], [744, 1133, 2], [768, 1024, 2],
];
const THEMES = [
  ['day', [0xf5, 0xf4, 0xf2], ' and (prefers-color-scheme: light)'],
  ['night', [0x07, 0x03, 0x0a], ' and (prefers-color-scheme: dark)'],
];

/** A one-colour PNG (indexed, so each file stays a few kilobytes). */
function png(w, h, [r, g, b]) {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (buf) => {
    let c = 0xffffffff;
    for (const x of buf) c = crcTable[(c ^ x) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const c = Buffer.alloc(4);
    c.writeUInt32BE(crc(td));
    return Buffer.concat([len, td, c]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 3; // indexed colour
  const raw = Buffer.alloc((w + 1) * h); // filter byte 0 + palette index 0 on every row
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('PLTE', Buffer.from([r, g, b])),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
const links = [];
for (const [theme, rgb, dark] of THEMES) {
  for (const [w, h, dpr] of DEVICES) {
    for (const portrait of [true, false]) {
      const [pw, ph] = portrait ? [w * dpr, h * dpr] : [h * dpr, w * dpr];
      const name = `${theme}-${pw}x${ph}.png`;
      writeFileSync(join(OUT, name), png(pw, ph, rgb));
      const media = `(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${dpr}) and (orientation: ${portrait ? 'portrait' : 'landscape'})${dark}`;
      links.push(`    <link rel="apple-touch-startup-image" media="${media}" href="/splash/${name}" />`);
    }
  }
}

const indexPath = join(ROOT, 'index.html');
const html = readFileSync(indexPath, 'utf8');
const block = `    <!-- STARTUP:START (made by scripts/splash-images.mjs) -->\n${links.join('\n')}\n    <!-- STARTUP:END -->`;
const next = /    <!-- STARTUP:START[\s\S]*?STARTUP:END -->/.test(html)
  ? html.replace(/    <!-- STARTUP:START[\s\S]*?STARTUP:END -->/, block)
  : html.replace('    <!-- SPLASH:START', `${block}\n    <!-- SPLASH:START`);
writeFileSync(indexPath, next);
console.log(`${readdirSync(OUT).length} images written to public/splash/`);
