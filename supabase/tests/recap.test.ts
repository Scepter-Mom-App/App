// "Your week with God": pages, skipping, no counts, dates, and the weekly-recap request.
import { describe, expect, it, vi } from 'vitest';
import {
  CATEGORY_THEMES,
  CATEGORY_WORDS,
  FALLBACK_BLESSINGS,
  FALLBACK_THEMES_BODY,
  FALLBACK_WINS,
  REQUESTS_HEAD,
  buildPages,
  coverLine,
  firstSentence,
  issueNumber,
  recapProblems,
  recapWeekFor,
  themesTitleFrom,
  weekLabel,
  weekWord,
  type RecapAi,
  type RecapOwn,
} from '../functions/_shared/recap.ts';
import { draftProblems, handleWeeklyRecap, weekIsOpen, type RecapAiDeps, type RecapDraft, type RecapStore } from '../functions/_shared/recapRequest.ts';
import { CATEGORIES } from '../../src/data/categories';
import library from '../functions/_shared/data/verse-library.json';
import type { Library } from '../functions/_shared/picker.ts';

const LIB = library as unknown as Library;

const AI_ROW: RecapAi = {
  week_start: '2026-11-30',
  word: 'Rest',
  blessing: 'You brought your days to God. He was with you in every one.',
  themes_title: 'Exhaustion and money worries.',
  themes_body: FALLBACK_THEMES_BODY,
  win_title: null,
  win_body: null,
  verse_ref: 'Isaiah 40:31',
  verse_category: 'exhaustion',
  source: 'ai',
};
const QUIET: RecapOwn = { highlightedWord: null, savedPrayer: null, openRequests: [], answered: [] };

describe('the pages', () => {
  it('a full week: seven pages in order, numbered', () => {
    const pages = buildPages(
      { ...AI_ROW, win_title: 'You asked for help.', win_body: 'That is strength.' },
      { highlightedWord: 'steadfast', savedPrayer: 'Lord, give me patience.', openRequests: ['Patience.', 'Bills.', 'Rest.'], answered: ['A steady job.'] },
    );
    expect(pages.map((p) => p.key)).toEqual(['word', 'carried', 'prayers', 'win', 'answered', 'verse', 'write']);
    expect(pages.map((p) => p.num)).toEqual(['01', '02', '03', '04', '05', '06', '07']);
    expect(pages[0].title).toBe('Steadfast.');
    // At most the two most recent open requests, under "He hasn't forgotten these."
    expect(pages[1].section).toEqual({ head: REQUESTS_HEAD, items: ['Patience.', 'Bills.'] });
    expect(pages[2]).toMatchObject({ title: 'Every prayer, heard.', body: 'One you saved: “Lord, give me patience.”' });
    expect(pages[4].title).toBe('He answered.');
    expect(pages[6].title).toBe('What will you carry into this week?');
  });

  it('a quiet week: empty pages are left out and the numbering follows', () => {
    const pages = buildPages(AI_ROW, QUIET);
    expect(pages.map((p) => p.key)).toEqual(['word', 'carried', 'verse', 'write']);
    expect(pages.map((p) => p.num)).toEqual(['01', '02', '03', '04']);
    expect(pages[1].section).toBeUndefined();
    expect(pages[0].title).toBe('Rest.');
  });

  it('word, verse and write back always appear', () => {
    const keys = buildPages({ ...AI_ROW, themes_title: null, themes_body: null }, QUIET).map((p) => p.key);
    expect(keys).toEqual(['word', 'verse', 'write']);
  });

  it('AI pages are marked; fallback weeks and her own pages are not', () => {
    const pages = buildPages(AI_ROW, { ...QUIET, savedPrayer: 'Lord.' });
    expect(pages.filter((p) => p.ai).map((p) => p.key)).toEqual(['word', 'carried']);
    expect(buildPages({ ...AI_ROW, source: 'fallback' }, QUIET).some((p) => p.ai)).toBe(false);
  });

  it('the cover line uses the real page count as a word', () => {
    expect(coverLine(7)).toBe('Your week, in seven short pages. Read them in any order.');
    expect(coverLine(4)).toBe('Your week, in four short pages. Read them in any order.');
    expect(coverLine(40)).toBe('Your week, in a few short pages. Read them in any order.');
  });

  it('never a count anywhere on the pages', () => {
    const pages = buildPages(AI_ROW, { highlightedWord: null, savedPrayer: 'Lord, thank You.', openRequests: ['Rest.'], answered: ['Sleep.'] });
    const text = JSON.stringify(pages.map(({ num: _n, verseRef: _v, ...p }) => p));
    expect(text).not.toMatch(/\d/);
    expect(text).not.toMatch(/came boldly|times this week|streak|missed/i);
  });
});

describe('helpers', () => {
  it('her word: the most tapped this week, the most recent on a tie', () => {
    expect(weekWord([{ word: 'peace' }, { word: 'strength' }, { word: 'Strength' }])).toBe('strength');
    expect(weekWord([{ word: 'peace' }, { word: 'rest' }])).toBe('peace');
    expect(weekWord([])).toBeNull();
  });

  it('first sentence of a saved prayer', () => {
    expect(firstSentence('Lord, I am tired. Help me rest.')).toBe('Lord, I am tired.');
    expect(firstSentence('No ending here')).toBe('No ending here');
  });

  it('the card shows Sunday, Monday and Tuesday for the week that ends on Sunday', () => {
    expect(recapWeekFor('2026-12-06')).toBe('2026-11-30'); // Sunday
    expect(recapWeekFor('2026-12-07')).toBe('2026-11-30'); // Monday
    expect(recapWeekFor('2026-12-08')).toBe('2026-11-30'); // Tuesday
    expect(recapWeekFor('2026-12-09')).toBeNull(); // Wednesday
    expect(recapWeekFor('2026-12-05')).toBeNull(); // Saturday
  });

  it('week label and issue number', () => {
    expect(weekLabel('2026-11-30')).toBe('Nov 30 – Dec 6');
    expect(issueNumber('2026-11-30', '2026-12-01')).toBe(1);
    expect(issueNumber('2026-12-14', '2026-12-01')).toBe(3);
    expect(issueNumber('2026-11-30', null)).toBe(1);
  });

  it('a word and a theme for every category', () => {
    for (const c of CATEGORIES) {
      expect(CATEGORY_WORDS[c.id], c.id).toBeTruthy();
      if (c.id !== 'something-else') expect(CATEGORY_THEMES[c.id], c.id).toBeTruthy();
    }
    expect(themesTitleFrom(['exhaustion', 'fear', 'worry for your kids', 'extra'])).toBe('Exhaustion, fear and worry for your kids.');
    expect(themesTitleFrom([])).toBeNull();
  });

  it('every line chosen ahead of time passes the rule checks', () => {
    for (const t of [...FALLBACK_BLESSINGS, FALLBACK_THEMES_BODY, ...FALLBACK_WINS.flatMap((w) => [w.title, w.body])]) expect(recapProblems(t), t).toEqual([]);
  });

  it('the rule checks catch counts, missed days, advice, quotes and "I"', () => {
    expect(recapProblems('You came boldly four times this week.')).not.toEqual([]);
    expect(recapProblems('You prayed 4 days.')).not.toEqual([]);
    expect(recapProblems('Even the days you missed, God was there.')).not.toEqual([]);
    expect(recapProblems('You should rest more.')).not.toEqual([]);
    expect(recapProblems('You wrote “I am tired”.')).not.toEqual([]);
    expect(recapProblems('I am so proud of you.')).not.toEqual([]);
    expect(recapProblems('This week felt like a crisis.')).not.toEqual([]);
    expect(recapProblems('You talked about therapy.')).not.toEqual([]);
    expect(recapProblems('God held you this week.')).toEqual([]);
  });
});

/* ---------- The request ---------- */

const NOW = new Date('2026-12-06T15:00:00Z'); // Sunday
const post = (body: unknown, token = 'good') =>
  new Request('https://x/weekly-recap', { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify(body) });

type Over = Partial<RecapStore> & { personalization?: boolean; entries?: { entry_date: string; body: string; locked?: boolean }[] };
function store(over: Over = {}) {
  const personalization = over.personalization ?? true;
  const entries = over.entries ?? [
    { entry_date: '2026-12-01', body: 'Tired after the night shift, worried about rent' },
    { entry_date: '2026-12-02', body: 'LOCKED secret about Dan', locked: true },
  ];
  const rows: RecapAi[] = [];
  return {
    rows,
    userFromToken: async (t: string) => (t === 'good' ? 'u1' : null),
    membershipStatus: async () => 'active',
    personalizationEnabled: async () => personalization,
    weekPrayers: vi.fn(async () => [{ categories: ['exhaustion', 'money'], celebration: false }, { categories: ['exhaustion'], celebration: false }]),
    // Mirrors recap_journal_week(): unlocked entries only, categories only.
    journalWeek: vi.fn(async () => entries.filter((e) => !e.locked).map(() => ({ categories: ['money'] }))),
    // Mirrors personalization_journal(): nothing unless personalization is on, never locked entries.
    journalForPersonalization: vi.fn(async () => (personalization ? entries.filter((e) => !e.locked).map(({ entry_date, body }) => ({ entry_date, body })) : [])),
    recapFor: vi.fn(async (_u: string, w: string) => rows.find((r) => r.week_start === w) ?? null),
    pastRecapVerses: vi.fn(async () => []),
    insertRecap: vi.fn(async (_u: string, row: RecapAi) => {
      if (rows.some((r) => r.week_start === row.week_start)) return false;
      rows.push({ ...row, seen_pages: [] });
      return true;
    }),
    aiCallsSince: async () => 0,
    logAiCalls: vi.fn(async () => {}),
    ...over,
  };
}

const GOOD: RecapDraft = {
  word: 'Rest',
  blessing: 'You brought your tired days to God. He held every one of them.',
  themes_title: 'Tiredness and worry about money.',
  themes_body: 'You did not carry these alone; you brought them to God.',
  win_title: '',
  win_body: '',
};

function ai(over: Partial<RecapAiDeps> = {}): RecapAiDeps & Record<keyof RecapAiDeps, ReturnType<typeof vi.fn>> {
  return {
    themes: vi.fn(async () => ['tiredness', 'worry about money']),
    recap: vi.fn(async () => GOOD),
    reviewRecap: vi.fn(async () => ({ pass: true, problems: [] })),
    ...over,
  } as never;
}

const deps = (s: ReturnType<typeof store>, a: RecapAiDeps | null = ai()) => ({ store: s as RecapStore, ai: a, library: LIB, now: () => NOW, random: () => 0 });
const read = async (r: Response) => ({ status: r.status, body: (await r.json()) as { recap: RecapAi | null; reason?: string; error?: string } });

describe('weekly-recap request', () => {
  it('signed out: 401', async () => {
    expect((await handleWeeklyRecap(post({ week_start: '2026-11-30' }, 'bad'), deps(store()))).status).toBe(401);
  });

  it('only a Monday, and only a week that has ended or ends today', async () => {
    expect((await read(await handleWeeklyRecap(post({ week_start: '2026-12-01' }), deps(store())))).status).toBe(400);
    expect((await read(await handleWeeklyRecap(post({ week_start: '2026-12-07' }), deps(store())))).status).toBe(400);
    expect(weekIsOpen('2026-11-30', NOW)).toBe(true);
    expect(weekIsOpen('2026-11-30', new Date('2026-12-08T23:00:00Z'))).toBe(true); // Tuesday night
    expect(weekIsOpen('2026-11-02', NOW)).toBe(false);
  });

  it('writes the week with AI, reviewed, from themes of unlocked entries only', async () => {
    const s = store();
    const a = ai();
    const { body } = await read(await handleWeeklyRecap(post({ week_start: '2026-11-30' }), deps(s, a)));
    expect(body.recap).toMatchObject({ word: 'Rest', source: 'ai', themes_title: 'Tiredness and worry about money.', win_title: null });
    expect(LIB.categories.exhaustion.refs).toContain(body.recap!.verse_ref);
    expect(a.themes).toHaveBeenCalledWith(['Tired after the night shift, worried about rent']);
    expect(JSON.stringify(a.themes.mock.calls)).not.toContain('LOCKED');
    expect(a.reviewRecap).toHaveBeenCalledTimes(1);
    expect(s.logAiCalls).toHaveBeenCalledWith('u1', ['themes', 'recap', 'check']);
    expect(s.rows).toHaveLength(1);
  });

  it('personalization off: no journal is read; themes come from her categories', async () => {
    const s = store({ personalization: false });
    const a = ai();
    await handleWeeklyRecap(post({ week_start: '2026-11-30' }), deps(s, a));
    expect(s.journalForPersonalization).not.toHaveBeenCalled();
    expect(a.themes).not.toHaveBeenCalled();
    expect(a.recap.mock.calls[0][0]).toMatchObject({ themes: ['exhaustion', 'money worries'] });
  });

  it('returns the stored week the second time, without calling the AI again', async () => {
    const s = store();
    const a = ai();
    await handleWeeklyRecap(post({ week_start: '2026-11-30' }), deps(s, a));
    const { body } = await read(await handleWeeklyRecap(post({ week_start: '2026-11-30' }), deps(s, a)));
    expect(body.recap?.word).toBe('Rest');
    expect(a.recap).toHaveBeenCalledTimes(1);
  });

  it('a draft that counts or fails the review is rewritten once, then words chosen ahead of time are used', async () => {
    const counting = ai({ recap: vi.fn(async () => ({ ...GOOD, blessing: 'You came boldly four times this week.' })) });
    const s1 = store();
    const r1 = (await read(await handleWeeklyRecap(post({ week_start: '2026-11-30' }), deps(s1, counting)))).body.recap!;
    expect(counting.recap).toHaveBeenCalledTimes(2);
    expect(r1.source).toBe('fallback');
    expect(FALLBACK_BLESSINGS).toContain(r1.blessing);
    expect(r1.word).toBe('Rest'); // exhaustion
    expect(r1.themes_title).toBe('Exhaustion and money worries.');

    const failing = ai({ reviewRecap: vi.fn(async () => ({ pass: false, problems: ['preachy'] })) });
    const r2 = (await read(await handleWeeklyRecap(post({ week_start: '2026-11-30' }), deps(store(), failing)))).body.recap!;
    expect(failing.reviewRecap).toHaveBeenCalledTimes(2);
    expect(r2.source).toBe('fallback');
  });

  it('a win only when she celebrated one', async () => {
    const s = store({ weekPrayers: vi.fn(async () => [{ categories: ['win'], celebration: true }]) });
    const a = ai({ recap: vi.fn(async () => ({ ...GOOD, win_title: 'A good thing happened.', win_body: 'God was glad with you.' })) });
    const r = (await read(await handleWeeklyRecap(post({ week_start: '2026-11-30' }), deps(s, a)))).body.recap!;
    expect(r).toMatchObject({ win_title: 'A good thing happened.', win_body: 'God was glad with you.' });
    expect(a.recap.mock.calls[0][0]).toMatchObject({ win: true });
  });

  it('no AI key: words chosen ahead of time', async () => {
    const r = (await read(await handleWeeklyRecap(post({ week_start: '2026-11-30' }), deps(store(), null)))).body.recap!;
    expect(r.source).toBe('fallback');
    expect(draftProblems({ word: r.word, blessing: r.blessing, themes_title: r.themes_title!, themes_body: r.themes_body!, win_title: '', win_body: '' }, false)).toEqual([]);
  });

  it('a quiet week (no prayers, no unlocked entries): no look-back', async () => {
    const s = store({ weekPrayers: vi.fn(async () => []), entries: [{ entry_date: '2026-12-01', body: 'x', locked: true }] });
    const { body } = await read(await handleWeeklyRecap(post({ week_start: '2026-11-30' }), deps(s)));
    expect(body).toEqual({ recap: null, reason: 'quiet' });
    expect(s.rows).toHaveLength(0);
  });

  it('not a member: nothing written, but a stored week can still be read', async () => {
    const s = store({ membershipStatus: async () => 'canceled' });
    expect((await read(await handleWeeklyRecap(post({ week_start: '2026-11-30' }), deps(s)))).body).toEqual({ recap: null, reason: 'membership' });
    s.rows.push({ ...AI_ROW, seen_pages: [] });
    expect((await read(await handleWeeklyRecap(post({ week_start: '2026-11-30' }), deps(s)))).body.recap?.word).toBe('Rest');
  });

  it('the daily AI limit: words chosen ahead of time, no AI calls', async () => {
    const a = ai();
    const s = store({ aiCallsSince: async () => 99 });
    const r = (await read(await handleWeeklyRecap(post({ week_start: '2026-11-30' }), deps(s, a)))).body.recap!;
    expect(r.source).toBe('fallback');
    expect(a.recap).not.toHaveBeenCalled();
  });

  it('AI that throws: words chosen ahead of time', async () => {
    const a = ai({ recap: vi.fn(async () => Promise.reject(new Error('down'))) });
    const r = (await read(await handleWeeklyRecap(post({ week_start: '2026-11-30' }), deps(store(), a)))).body.recap!;
    expect(r.source).toBe('fallback');
  });

  it('avoids verses from earlier look-backs', async () => {
    const used = LIB.categories.exhaustion.refs.slice(0, -1).map((verse_ref) => ({ verse_category: 'exhaustion', verse_ref }));
    const s = store({ pastRecapVerses: vi.fn(async () => used) });
    const r = (await read(await handleWeeklyRecap(post({ week_start: '2026-11-30' }), deps(s)))).body.recap!;
    expect(r.verse_ref).toBe(LIB.categories.exhaustion.refs.at(-1));
  });
});
