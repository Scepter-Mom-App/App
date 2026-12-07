import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// WCAG AA: normal text needs a contrast ratio of at least 4.5:1.
// These are every text/background pairing the design system uses.
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}
function ratio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const PAPER = '#F5F4F2';
const WHITE = '#FFFFFF';

const TEXT_PAIRS: [string, string, string][] = [
  ['ink on paper', '#1B1320', PAPER],
  ['grey on paper', '#6E6672', PAPER],
  ['light grey (AI note) on paper', '#756D79', PAPER],
  ['grey on white', '#6E6672', WHITE],
  ['tyrian on paper', '#66023C', PAPER],
  ['secondary on paper', '#7E1250', PAPER],
  ['ink-soft on white', '#3E3542', WHITE],
  ['paper on ink (primary button)', PAPER, '#1B1320'],
  ['paper on tyrian (pressed button)', PAPER, '#66023C'],
  ['white on tyrian (selected choice tick)', WHITE, '#66023C'],
];

// Night theme (Barbara, 2026-12-07): read the real values from tokens.css, so a change there is checked too.
const tokensCss = readFileSync(join(import.meta.dirname, '..', 'styles', 'tokens.css'), 'utf8');
const darkBlock = tokensCss.slice(tokensCss.indexOf(":root[data-theme='dark']"));
function dark(name: string): string {
  const m = new RegExp(`(?:^|\\s)--${name}:\\s*(#[0-9a-fA-F]{6})`).exec(darkBlock);
  if (!m) throw new Error(`no night value for --${name}`);
  return m[1];
}
const NIGHT_PAIRS: [string, string, string][] = [
  ['ink on page', 'ink', 'paper'],
  ['ink on raised leaf', 'ink', 'white'],
  ['ink-soft on leaf', 'ink-soft', 'white'],
  ['grey (small labels) on page', 'grey', 'paper'],
  ['grey on leaf', 'grey', 'white'],
  ['light grey (AI note) on page', 'grey-light', 'paper'],
  ['light grey on leaf', 'grey-light', 'white'],
  ['rose accent (links) on page', 'tyrian', 'paper'],
  ['rose accent on leaf', 'tyrian', 'white'],
  ['secondary accent on page', 'tyrian-2', 'paper'],
  ['button text on wine button', 'btn-ink', 'btn-bg'],
  ['button text on pressed button', 'btn-ink', 'btn-bg-hover'],
  ['tick on rose (selected choice)', 'on-accent', 'tyrian'],
  ['page colour on rose (chosen word)', 'paper', 'tyrian'],
  ['look-back card text', 'card-ink', 'card-bg'],
];
// The look-back at night: Barbara's colours (text on page, and text on a blob or button).
const NIGHT_RECAP: [string, string, string][] = [
  ['word', '#EAD9D6', '#2E0D1A'],
  ['word blob', '#EAD9D6', '#6E2742'],
  ['carried', '#DCDDE6', '#1B2230'],
  ['carried blob', '#DCDDE6', '#3E4C68'],
  ['prayers', '#DCDCCB', '#1F2619'],
  ['prayers blob', '#DCDCCB', '#6B4128'],
  ['win', '#EEE1C4', '#2C2210'],
  ['win blob', '#EEE1C4', '#743A2E'],
  ['answered', '#EADFCD', '#2A2218'],
  ['answered blob', '#EADFCD', '#5E4A32'],
  ['verse', '#DED6EE', '#1C1630'],
  ['verse blob', '#DED6EE', '#4E3460'],
  ['write back', '#E2D4D0', '#120A10'],
  ['write back blob', '#E2D4D0', '#4E1F32'],
  ['contents', '#D9CBC6', '#0E0810'],
];

describe('night theme contrast (WCAG AA, small labels included)', () => {
  it.each(NIGHT_PAIRS)('%s passes 4.5:1', (_name, fg, bg) => {
    expect(ratio(dark(fg), dark(bg))).toBeGreaterThanOrEqual(4.5);
  });
  it.each(NIGHT_RECAP)('look-back %s passes 4.5:1', (_name, fg, bg) => {
    expect(ratio(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });
  it('is truly dim: near-black page, no pure white, no light fills', () => {
    expect(luminance(dark('paper'))).toBeLessThan(0.005);
    expect(luminance(dark('white'))).toBeLessThan(0.01);
    expect(luminance(dark('btn-bg'))).toBeLessThan(0.03);
    expect(dark('ink').toLowerCase()).not.toBe('#ffffff');
    expect(tokensCss).toMatch(/@media screen \{\s*:root\[data-theme='dark'\]/); // printing stays on white paper
  });
  it('button outlines stay visible (3:1 for controls)', () => {
    expect(ratio(dark('btn-line'), dark('paper'))).toBeGreaterThanOrEqual(3);
  });
});

describe('color contrast (WCAG AA)', () => {
  it.each(TEXT_PAIRS)('%s passes 4.5:1', (_name, fg, bg) => {
    expect(ratio(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });

  it('gilt is not used for text (decorative only)', () => {
    // Gilt on paper is below 4.5:1, which is why the design system only uses it for rules.
    expect(ratio('#A88550', PAPER)).toBeLessThan(4.5);
  });
});
