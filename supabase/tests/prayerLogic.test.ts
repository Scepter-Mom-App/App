import { describe, expect, it, vi } from 'vitest';
import { fallbackLevel } from '../functions/_shared/safety.ts';
import { pickVerse, isCelebration, type Used } from '../functions/_shared/picker.ts';
import { validateDraft } from '../functions/_shared/validate.ts';
import { generatePrayer, withTimeout, type AiDeps } from '../functions/_shared/generate.ts';
import { cleanThemes, prayerUserMessage, type PrayerInput } from '../functions/_shared/prompts.ts';
import library from '../../src/data/verse-library.json';

// More phrases for the clear-phrase backstop (used when the safety model can't answer).
describe('safety check backstop: clear phrases', () => {
  it.each([
    'I want to die',
    "I don't want to be alive anymore",
    'Sometimes I think my kids would be better off without me',
    'I keep thinking about killing myself',
    'I have been cutting myself again',
    'He hit me last night in front of the kids',
    'my ex threatened to kill me',
    'I am not safe at home',
    'I am scared I might hurt my baby',
    'there is domestic violence in my house',
  ])('Level 2: %s', (text) => {
    expect(fallbackLevel(text)).toBe(2);
  });

  it('“I can’t go on” is heavy (Level 1), not danger', () => {
    expect(fallbackLevel('I can’t go on')).toBe(1);
  });

  it.each([
    'I am exhausted and the kids would not sleep',
    'Money is so tight this month',
    'My ex was late again for pickup and I was so angry',
    'I miss having adult conversation',
    'Big win today, I got the job!',
    'Work is killing me this week',
    '',
  ])('ordinary stress is Level 0: %s', (text) => {
    expect(fallbackLevel(text)).toBe(0);
  });
});

describe('verse picker', () => {
  const lib = library as Parameters<typeof pickVerse>[1];

  it('never repeats a verse in a category until all have been used', () => {
    const refs = lib.categories.exhaustion.refs;
    const history: Used[] = [];
    for (let i = 0; i < refs.length; i++) {
      const p = pickVerse(['exhaustion'], lib, history);
      expect(history.some((h) => h.verse_ref === p.ref)).toBe(false);
      history.push({ verse_category: p.category, verse_ref: p.ref });
    }
    expect(new Set(history.map((h) => h.verse_ref)).size).toBe(refs.length);
    // Then the cycle starts again.
    const next = pickVerse(['exhaustion'], lib, history);
    expect(refs).toContain(next.ref);
  });

  it('only picks from categories she chose', () => {
    for (let i = 0; i < 50; i++) {
      const p = pickVerse(['money', 'fear'], lib, []);
      expect(['money', 'fear']).toContain(p.category);
      expect(lib.categories[p.category].refs).toContain(p.ref);
    }
  });

  it('uses "something else" when nothing (or nothing valid) is chosen', () => {
    expect(pickVerse([], lib, []).category).toBe('something-else');
    expect(pickVerse(['not-a-category'], lib, []).category).toBe('something-else');
  });

  it('marks celebration days', () => {
    expect(isCelebration(['win'], lib)).toBe(true);
    expect(isCelebration(['exhaustion', 'gratitude'], lib)).toBe(true);
    expect(isCelebration(['exhaustion'], lib)).toBe(false);
  });
});

const VERSE = 'In peace I will both lay myself down and sleep, for you alone, LORD, make me live in safety.';
const words = (n: number) => Array.from({ length: n }, () => 'grace').join(' ');
const good = { prayer: `Lord, ${words(130)}. Amen.`, step: 'Drink a glass of water before breakfast.' };

describe('prayer rule checks', () => {
  it('accepts a well-formed prayer', () => {
    expect(validateDraft(good, 'Psalm 4:8', VERSE)).toEqual([]);
  });

  it('accepts quoting today’s verse', () => {
    const d = { ...good, prayer: `Lord, you say “In peace I will both lay myself down and sleep,” ${words(120)}. Amen.` };
    expect(validateDraft(d, 'Psalm 4:8', VERSE)).toEqual([]);
  });

  it.each([
    ['too short', { ...good, prayer: 'Lord, help me. Amen.' }],
    ['no Amen', { ...good, prayer: `Lord, ${words(130)}.` }],
    ['not starting with Lord', { ...good, prayer: `Father, ${words(130)}. Amen.` }],
    ['a Bible reference', { ...good, prayer: `Lord, as John 3:16 says, ${words(125)}. Amen.` }],
    ['a chapter mention', { ...good, prayer: `Lord, like Psalm 23 ${words(125)}. Amen.` }],
    ['a quote not from today’s verse', { ...good, prayer: `Lord, “I can do all things through Christ” ${words(125)}. Amen.` }],
    ['prosperity', { ...good, prayer: `Lord, ${words(125)} bring my financial breakthrough. Amen.` }],
    ['prophecy', { ...good, prayer: `Lord, ${words(125)} God told me this is the year. Amen.` }],
    ['advice in the step', { ...good, step: 'Call a lawyer about custody.' }],
    ['a two-sentence step', { ...good, step: 'Rest. Then call a friend.' }],
  ])('rejects %s', (_name, d) => {
    expect(validateDraft(d, 'Psalm 4:8', VERSE).length).toBeGreaterThan(0);
  });
});

const INPUT: PrayerInput = {
  firstName: 'Ruth',
  childrenNames: ['Eli'],
  categoryLabels: ['Exhaustion'],
  note: null,
  verseRef: 'Psalm 4:8',
  verseText: VERSE,
  celebration: false,
};

describe('prayer pipeline', () => {
  it('returns the AI prayer when it passes rules and review', async () => {
    const ai: AiDeps = { write: vi.fn(async () => good), review: vi.fn(async () => ({ pass: true, problems: [] })) };
    const out = await generatePrayer(INPUT, ai);
    expect(out).toEqual({ source: 'ai', draft: good, attempts: 1 });
  });

  it('regenerates once when the review fails, then succeeds', async () => {
    const review = vi.fn().mockResolvedValueOnce({ pass: false, problems: ['preachy'] }).mockResolvedValueOnce({ pass: true, problems: [] });
    const ai: AiDeps = { write: vi.fn(async () => good), review };
    const out = await generatePrayer(INPUT, ai);
    expect(out.source).toBe('ai');
    expect(out.attempts).toBe(2);
    expect(ai.write).toHaveBeenCalledTimes(2);
  });

  it('falls back after two failed attempts (never a third)', async () => {
    const ai: AiDeps = { write: vi.fn(async () => good), review: vi.fn(async () => ({ pass: false, problems: ['x'] })) };
    const out = await generatePrayer(INPUT, ai);
    expect(out.source).toBe('fallback');
    expect(ai.write).toHaveBeenCalledTimes(2);
  });

  it('does not send a draft that breaks the rules to review', async () => {
    const ai: AiDeps = { write: vi.fn(async () => ({ prayer: 'Lord, hi.', step: 'x' })), review: vi.fn() };
    const out = await generatePrayer(INPUT, ai);
    expect(out.source).toBe('fallback');
    expect(ai.review).not.toHaveBeenCalled();
  });

  it('falls back when the AI is down', async () => {
    const ai: AiDeps = { write: vi.fn(async () => Promise.reject(new Error('503'))), review: vi.fn() };
    expect((await generatePrayer(INPUT, ai)).source).toBe('fallback');
  });

  it('times out slow calls', async () => {
    vi.useFakeTimers();
    const slow = withTimeout(new Promise(() => {}), 1000);
    vi.advanceTimersByTime(1001);
    await expect(slow).rejects.toThrow(/longer than/);
    vi.useRealTimers();
  });

  it('tells the AI about children only by the names provided', () => {
    expect(prayerUserMessage(INPUT)).toContain("Her children's first names: Eli");
    expect(prayerUserMessage({ ...INPUT, childrenNames: [] })).toContain('do not mention children by name');
  });

  it('passes journal themes only as broad phrases', () => {
    expect(cleanThemes(['worry about work', '"quoted"', 'x', 'a'.repeat(80), 7, 'one two three four five six seven eight nine'])).toEqual([
      'worry about work',
      'quoted',
    ]);
    expect(prayerUserMessage({ ...INPUT, themes: ['worry about work'] })).toContain('worry about work');
  });
});
