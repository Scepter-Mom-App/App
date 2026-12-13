// Barbara, 2026-12-13: "Unreviewed verses must never be shown to users. Only verses I've approved go into
// rotation." Her no-repeat history is per verse, across all topics.
import { describe, expect, it, vi } from 'vitest';
import { approvedVerses, chooseFallback, onlyApproved, pickVerse, servedLibrary, usableCategories, type Library } from '../functions/_shared/picker.ts';
import { handleDailyPrayer, type NewPrayer, type PrayerRow, type Store } from '../functions/_shared/dailyPrayer.ts';
import { fallbackWisdom } from '../functions/_shared/wisdomRequest.ts';
import library from '../../src/data/verse-library.json';
import versesFile from '../../src/data/verses.json';
import fallbacks from '../../src/data/fallback-prayers.json';

const lib: Library = {
  categories: {
    fear: { label: 'Fear', group: 'carrying', reviewed: false, refs: ['Psalm 4:8', 'Psalm 23:4', 'Isaiah 41:10'] },
    rest: { label: 'Rest', group: 'always', reviewed: false, refs: ['Psalm 4:8', 'Psalm 3:5'] },
    'something-else': { label: 'Something else', group: 'always', reviewed: false, refs: ['John 14:27'] },
  },
};

const table = (rows: unknown[]) => ({ from: (t: string) => ({ select: async () => ({ data: t === 'verse_approvals' ? rows : [], error: null }) }) });

describe('approved verses only', () => {
  it('keeps approved verses and leaves out a topic with none', () => {
    const l = onlyApproved(lib, new Set(['Psalm 4:8']));
    expect(l.categories.fear.refs).toEqual(['Psalm 4:8']);
    expect(l.categories.rest.refs).toEqual(['Psalm 4:8']);
    expect(l.categories['something-else']).toBeUndefined();
    for (let i = 0; i < 20; i++) expect(pickVerse(['fear'], l, []).ref).toBe('Psalm 4:8');
  });

  it('with nothing approved there is no topic at all (never an unreviewed verse)', () => {
    expect(usableCategories(['fear'], onlyApproved(lib, new Set()))).toEqual([]);
  });

  it('a topic she chose without approved verses falls back to one that has them', () => {
    expect(usableCategories(['fear'], onlyApproved(lib, new Set(['John 14:27'])))).toEqual(['something-else']);
  });

  it('the functions read approvals and removals; if approvals can’t be read, nothing is shown', async () => {
    const served = await servedLibrary(lib, {
      from: (t: string) => ({
        select: async () => ({ data: t === 'verse_approvals' ? [{ ref: 'Psalm 4:8' }, { ref: 'Psalm 23:4' }] : [{ category: 'fear', ref: 'Psalm 4:8' }], error: null }),
      }),
    });
    expect(served.categories.fear.refs).toEqual(['Psalm 23:4']);
    expect(served.categories.rest.refs).toEqual(['Psalm 4:8']);
    expect(await approvedVerses({ from: () => ({ select: async () => ({ data: null, error: { message: 'down' } }) }) })).toEqual(new Set());
    expect(await approvedVerses(table([{ ref: 'Psalm 3:5' }]))).toEqual(new Set(['Psalm 3:5']));
  });
});

describe('no-repeat history is per verse, across topics', () => {
  it('a verse used under Rest counts as used under Fear too', () => {
    const l = onlyApproved(lib, new Set(['Psalm 4:8', 'Psalm 23:4']));
    for (let i = 0; i < 20; i++) expect(pickVerse(['fear'], l, [{ verse_category: 'rest', verse_ref: 'Psalm 4:8' }]).ref).toBe('Psalm 23:4');
  });
});

describe('pre-written prayers keep their own verse', () => {
  const fb = [
    { category: 'fear', ref: 'Psalm 23:4', prayer: 'a', step: 's' },
    { category: 'rest', ref: 'Psalm 3:5', prayer: 'b', step: 's' },
  ];
  it('only one whose verse is approved, from her topic first', () => {
    const l = onlyApproved(lib, new Set(['Psalm 4:8', 'Psalm 3:5']));
    expect(chooseFallback(fb, l, 'fear', ['fear'])?.ref).toBe('Psalm 3:5'); // fear's own prayer has an unapproved verse
    expect(chooseFallback(fb, onlyApproved(lib, new Set(['Psalm 4:8'])), 'fear', ['fear'])).toBeNull();
  });
});

describe('daily-prayer', () => {
  function store(): Store {
    const prayers: PrayerRow[] = [];
    return {
      userFromToken: async () => 'u',
      findPrayer: async () => null,
      profile: async () => ({ first_name: 'Ruth', children_names: [], heart_categories: [], personalization_enabled: false, health_consent_at: null }),
      journalForPersonalization: async () => [],
      membership: async () => ({ status: 'active', prayersCount: 0 }),
      rememberCategories: async () => {},
      history: async () => [],
      aiCallsSince: async () => 0,
      logAiCalls: async () => {},
      insertPrayer: async (row: NewPrayer) => {
        const saved = { ...row, id: 'p1', saved: false, rating: null, rating_note: null };
        prayers.push(saved);
        return saved;
      },
    };
  }
  const post = () =>
    new Request('https://x/daily-prayer', { method: 'POST', headers: { Authorization: 'Bearer t' }, body: JSON.stringify({ date: '2026-12-13', categories: ['fear'] }) });
  const deps = (approved: string[], ai: null | { write: () => Promise<never> } = null) => ({
    store: store(),
    ai: ai as never,
    library: onlyApproved(library as Library, new Set(approved)),
    verses: versesFile.verses,
    fallbacks,
    now: () => new Date('2026-12-13T13:00:00Z'),
  });

  it('nothing approved yet: no prayer, and no AI call', async () => {
    const write = vi.fn();
    const body = await (await handleDailyPrayer(post(), deps([], { write } as never))).json();
    expect(body).toEqual({ status: 'unavailable' });
    expect(write).not.toHaveBeenCalled();
  });

  it('a pre-written prayer comes only with an approved verse', async () => {
    const f = fallbacks.find((x) => x.category === 'fear')!;
    const body = await (await handleDailyPrayer(post(), deps([f.ref]))).json();
    expect(body.status).toBe('ok');
    expect(body.prayer.verse_ref).toBe(f.ref);
    expect(body.prayer.prayer).toBe(f.prayer);
  });
});

describe('Ask for Wisdom', () => {
  it('a pre-written answer shows only approved verses', () => {
    const l = onlyApproved(library as Library, new Set(['James 1:5']));
    for (let i = 0; i < 10; i++) {
      for (const v of fallbackWisdom(l, versesFile.verses).verses) expect(v.ref).toBe('James 1:5');
    }
    expect(fallbackWisdom(onlyApproved(library as Library, new Set()), versesFile.verses).verses).toEqual([]);
  });
});
