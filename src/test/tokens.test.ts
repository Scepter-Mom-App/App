// Design checkpoint (Barbara, 2026-12-07): one shared style file. Every colour, spacing step, corner and
// animation timing lives in src/styles/tokens.css; these checks stop a new one being written anywhere else.
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = join(import.meta.dirname, '..', '..');
const src = join(root, 'src');
const tokens = readFileSync(join(src, 'styles', 'tokens.css'), 'utf8').toLowerCase();

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return n === 'test' ? [] : files(p);
    return /\.(css|ts|tsx)$/.test(n) ? [p] : [];
  });
}
const all = files(src).filter((f) => !f.endsWith(join('styles', 'tokens.css')));
const COLOUR = /#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b|rgba?\(\s*\d/g;
// Places that cannot read CSS (the share image is drawn on a canvas, the browser bar colour is set from code,
// the design page names each colour): they may repeat a value, as long as it is one from tokens.css.
const MIRRORS = ['src/lib/shareCard.ts', 'src/lib/theme.ts', 'src/pages/DesignPreview.tsx'];

describe('one shared style file', () => {
  it('no colour is written outside tokens.css', () => {
    const stray = all
      .filter((f) => !MIRRORS.includes(relative(root, f)))
      .flatMap((f) => (readFileSync(f, 'utf8').match(COLOUR) ?? []).map((c) => `${relative(root, f)}: ${c}`));
    expect(stray).toEqual([]);
  });

  it('colours repeated in code and in the opening splash are the ones in tokens.css', () => {
    const html = readFileSync(join(root, 'index.html'), 'utf8');
    const splash = html.slice(html.indexOf('SPLASH:START'), html.indexOf('SPLASH:END'));
    const hexes = [...MIRRORS.map((f) => readFileSync(join(root, f), 'utf8')), splash].flatMap((t) => t.match(/#[0-9a-fA-F]{6}\b/g) ?? []);
    const triplets = [...splash.matchAll(/--b\d: (\d{1,3}, \d{1,3}, \d{1,3});/g)].map((m) => m[1]);
    expect(triplets).toHaveLength(6);
    const missing = [...hexes, ...triplets].filter((c) => !tokens.includes(c.toLowerCase()));
    expect(missing).toEqual([]);
  });

  it('spacing uses the scale (--space-*), apart from hairlines of 1–2px', () => {
    const css = all.filter((f) => f.endsWith('.css'));
    const off = css.flatMap((f) =>
      [...readFileSync(f, 'utf8').matchAll(/(?:margin|padding|gap)[a-z-]*\s*:\s*([^;{}]+);/g)]
        .filter((m) => /\b([3-9]|\d{2,})px\b|\d(\.\d+)?rem\b/.test(m[1]))
        .map((m) => `${relative(root, f)}: ${m[0]}`),
    );
    expect(off).toEqual([]);
  });

  it('animations use the shared timings and the one calm curve', () => {
    const css = all.filter((f) => f.endsWith('.css') && !f.endsWith('night.css')); // night prayer keeps its long, slow drifts
    const off = css.flatMap((f) =>
      readFileSync(f, 'utf8')
        .split('\n')
        .filter((l) => /cubic-bezier|\b(transition|animation)\b[^:]*:.*\b\d*\.?\d+m?s\b/.test(l) && !/var\(--dur-|var\(--ease|0\.01m?s|\d+s var\(--ease-soft\)/.test(l))
        .map((l) => `${relative(root, f)}: ${l.trim()}`),
    );
    expect(off).toEqual([]);
  });

  it('fonts: EB Garamond and Schibsted Grotesk only, stored in the app (no Google, no system fonts)', () => {
    const html = readFileSync(join(root, 'index.html'), 'utf8');
    expect(html).not.toContain('fonts.googleapis.com');
    expect(tokens).toContain("--serif: 'eb garamond', serif");
    expect(tokens).toContain("--sans: 'schibsted grotesk', sans-serif");
    const families = all.flatMap((f) => readFileSync(f, 'utf8').match(/font-family:[^;]+;/g) ?? []);
    expect(families.filter((d) => !/var\(--(serif|sans)\)/.test(d))).toEqual([]);
    for (const banned of ['Fraunces', 'Georgia', 'Helvetica', 'Arial', 'Times New Roman', 'system-ui']) {
      expect(all.some((f) => readFileSync(f, 'utf8').includes(banned)), banned).toBe(false);
    }
  });

  it('every heading in the app is EB Garamond 400, except the small uppercase group labels (interface text)', () => {
    // Each class used on an <h1>–<h4> must set the serif at 400 somewhere in the styles.
    const tsx = all.filter((f) => f.endsWith(".tsx"));
    const classes = new Set<string>();
    for (const f of tsx) {
      for (const m of readFileSync(f, 'utf8').matchAll(/<h[1-4][^>]*className="([^"]*)"/g)) classes.add(m[1].split(' ')[0]);
    }
    const css = all.filter((f) => f.endsWith('.css')).map((f) => readFileSync(f, 'utf8')).join('\n');
    const allowed = new Set(['choice-group__title', 'visually-hidden']);
    const off = [...classes].filter((cls) => {
      if (allowed.has(cls)) return false;
      const re = new RegExp(`\\.${cls}[^{]*\\{([^}]*)\\}`, 'g');
      const blocks = [...css.matchAll(re)].map((m) => m[1]).join(';');
      return !(blocks.includes('var(--serif)') && !/font-weight:\s*(500|600|700)/.test(blocks));
    });
    expect(off).toEqual([]);
  });

  it('every heading style is EB Garamond', () => {
    const css = readFileSync(join(src, 'styles', 'components.css'), 'utf8');
    for (const cls of ['.h1', '.h2', '.h-serif']) {
      const block = css.slice(css.indexOf(`${cls} {`) > -1 ? css.indexOf(`${cls} {`) : css.indexOf(`${cls},`));
      expect(block.slice(0, block.indexOf('}'))).toContain('var(--serif)');
    }
  });
});
