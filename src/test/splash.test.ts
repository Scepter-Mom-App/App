// The opening splash (Barbara, 2026-12-07) lives in index.html so it shows before the app loads.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..', '..');
const html = readFileSync(join(ROOT, 'index.html'), 'utf8');

describe('opening splash', () => {
  it('plays about 4 seconds, once per fresh open, and a tap skips it', () => {
    expect(html).toContain('setTimeout(finish, 3800)');
    expect(html).toContain("sessionStorage.getItem('scepter.splashSeen')");
    expect(html).toContain("splash.addEventListener('click', finish)");
  });

  it('uses the night look whenever the night theme is on, so it hands off into a dark Today', () => {
    expect(html).toContain("document.documentElement.dataset.theme === 'dark'");
    expect(html.indexOf('THEME:START')).toBeLessThan(html.indexOf('SPLASH:START'));
    expect(html).toContain("html[data-theme='dark'] { background: #07030a; }");
  });

  it('can be previewed: CONFIG at the top of the script, or ?splash=day / ?splash=night', () => {
    expect(html).toContain('var CONFIG = { force: null, preview: false };');
    expect(html).toContain('[?&]splash=(day|night)');
    expect(html).toContain('(seen && !CONFIG.preview)');
  });

  it('never delays the help pages', () => {
    expect(html).toMatch(/support\|safety/);
  });

  it('keeps a calm fade-only version for Reduce Motion', () => {
    expect(html).toMatch(/@media \(prefers-reduced-motion: reduce\)[\s\S]*sp-rmFade/);
  });

  it('uses the app’s wordmark: EB Garamond with the period in Tyrian', () => {
    expect(html).toContain("font-family: 'EB Garamond'");
    expect(html).toContain('--dot: #66023c');
  });

  it('has a plain startup image for every listed iPhone and iPad size, day and night, both orientations', () => {
    const links = [...html.matchAll(/rel="apple-touch-startup-image" media="([^"]+)" href="\/splash\/([^"]+)"/g)];
    expect(links).toHaveLength(84);
    for (const [, media, file] of links) {
      expect(existsSync(join(ROOT, 'public', 'splash', file))).toBe(true);
      expect(media).toMatch(/prefers-color-scheme: (light|dark)/);
    }
    expect(links.some(([, m]) => m.includes('device-width: 820px') && m.includes('landscape'))).toBe(true); // iPad Air
  });
});
