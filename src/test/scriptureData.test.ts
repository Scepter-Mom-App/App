import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import versesFile from '../data/verses.json';
import library from '../data/verse-library.json';
import fallbacks from '../data/fallback-prayers.json';
import notesFile from '../data/verse-notes.json';
import { CATEGORIES } from '../data/categories';
import { DIVINE_NAME, forSpeech, formatRef, lookup, parseRef } from '../../supabase/functions/_shared/scripture.ts';

const verses = versesFile.verses as Record<string, string>;
const notes: Record<string, string> = notesFile.notes;
const cats = library.categories as Record<string, { label: string; group: string; reviewed: boolean; refs: string[] }>;
const ROOT = join(import.meta.dirname, '..', '..');

describe('verse library', () => {
  it('has exactly the app’s categories, with matching labels and groups', () => {
    expect(Object.keys(cats).sort()).toEqual(CATEGORIES.map((c) => c.id).sort());
    for (const c of CATEGORIES) {
      expect(cats[c.id].label).toBe(c.label);
      expect(cats[c.id].group).toBe(c.group);
    }
  });

  // Barbara, 2026-12-13: deep topics 80–120 (kids 76: no verse stretched out of context to reach a number),
  // narrow topics 40–60.
  const DEEP = new Set(['fear', 'strength', 'kids', 'exhaustion', 'rest', 'gratitude', 'something-else']);
  it.each(Object.entries(cats))('%s has the right number of unique references', (id, cat) => {
    expect(cat.refs.length).toBeGreaterThanOrEqual(DEEP.has(id) ? 75 : 40);
    expect(cat.refs.length).toBeLessThanOrEqual(DEEP.has(id) ? 120 : 60);
    expect(new Set(cat.refs).size).toBe(cat.refs.length);
  });

  it('every passage has a short "About this verse" line, and nothing else does', () => {
    const all = new Set(Object.values(cats).flatMap((c) => c.refs));
    expect(new Set(Object.keys(notes))).toEqual(all);
    for (const [ref, line] of Object.entries(notes)) {
      expect(line.split(/\s+/).length, ref).toBeLessThan(25);
      expect(line, ref).not.toMatch(/crisis|concerning|flagged|detected/i);
    }
  });

  it('a passage is at most 3 verses (except the 8 longer ones in the first library)', () => {
    const LONGER = ['Psalm 139:7-10', 'Psalm 73:23-26', '1 Corinthians 13:4-7', 'Isaiah 40:28-31', 'Psalm 103:10-14', 'Psalm 103:1-5', 'Luke 1:46-49', 'Psalm 103:2-5'];
    for (const r of new Set(Object.values(cats).flatMap((c) => c.refs))) {
      const p = parseRef(r);
      if (!LONGER.includes(r)) expect(p.end - p.start, r).toBeLessThan(3);
    }
  });

  it('every reference is written in canonical form and its text is in verses.json', () => {
    for (const cat of Object.values(cats)) {
      for (const r of cat.refs) {
        expect(formatRef(parseRef(r))).toBe(r);
        expect(lookup(r, verses).length).toBeGreaterThan(10);
      }
    }
  });

  it('records where the text came from', () => {
    expect(versesFile.source.translation).toBe('World English Bible');
    expect(versesFile.source.sha256OfText).toMatch(/^[0-9a-f]{64}$/);
  });

  it('never contains "Yahweh" (the LORD edition is used)', () => {
    for (const t of Object.values(verses)) expect(t).not.toMatch(/Yahweh/);
  });

  it('keeps Psalm titles out of verse text', () => {
    expect(verses['PSA 46:1']).toBe('God is our refuge and strength, a very present help in trouble.');
    for (const [key, title] of Object.entries(versesFile.psalmTitles as Record<string, string>)) {
      expect(verses[key].startsWith(title)).toBe(false);
    }
  });
});

describe('fallback prayers', () => {
  it.each(CATEGORIES.map((c) => c.id))('%s has at least 5', (id) => {
    expect(fallbacks.filter((f) => f.category === id).length).toBeGreaterThanOrEqual(5);
  });

  it('are 120 to 180 words, first person to the Lord, end with Amen, and use a verse from their category', () => {
    for (const f of fallbacks) {
      const words = f.prayer.split(/\s+/).length;
      expect(words, f.ref).toBeGreaterThanOrEqual(120);
      expect(words, f.ref).toBeLessThanOrEqual(180);
      expect(f.prayer.startsWith('Lord,')).toBe(true);
      expect(f.prayer.endsWith('Amen.')).toBe(true);
      expect(cats[f.category].refs).toContain(f.ref);
      expect(f.step.length).toBeGreaterThan(10);
    }
  });

  it('night prayers always end with the promised words', () => {
    for (const f of fallbacks.filter((x) => x.category === 'rest')) {
      expect(f.prayer).toMatch(/I can rest now\. God is in charge\. Amen\.$/);
    }
  });
});

describe('server copies', () => {
  it.each(['verses.json', 'verse-library.json', 'fallback-prayers.json'])('%s matches src/data (run scripts/build-verses.ts)', (f) => {
    const a = readFileSync(join(ROOT, 'src/data', f), 'utf8');
    const b = readFileSync(join(ROOT, 'supabase/functions/_shared/data', f), 'utf8');
    expect(b).toBe(a);
  });
});

describe('reference helpers', () => {
  it('parses and formats references', () => {
    expect(parseRef('Psalm 23:1-3')).toEqual({ book: 'PSA', chapter: 23, start: 1, end: 3 });
    expect(formatRef(parseRef('1 john 4:18'))).toBe('1 John 4:18');
    expect(() => parseRef('Hezekiah 1:1')).toThrow();
  });

  it('reads the divine name naturally aloud', () => {
    expect(forSpeech('The LORD is my shepherd. GOD, the Lord, is my strength. The LORD’S hand.')).toBe(
      'The Lord is my shepherd. God, the Lord, is my strength. The Lord’s hand.',
    );
    expect('the LORD'.match(DIVINE_NAME)).toEqual(['LORD']);
  });
});
