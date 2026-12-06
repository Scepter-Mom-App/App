import { describe, expect, it } from 'vitest';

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

describe('color contrast (WCAG AA)', () => {
  it.each(TEXT_PAIRS)('%s passes 4.5:1', (_name, fg, bg) => {
    expect(ratio(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });

  it('gilt is not used for text (decorative only)', () => {
    // Gilt on paper is below 4.5:1, which is why the design system only uses it for rules.
    expect(ratio('#A88550', PAPER)).toBeLessThan(4.5);
  });
});
