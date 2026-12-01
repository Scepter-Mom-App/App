import { describe, expect, it, vi } from 'vitest';
import { handleDailyPrayer, type Deps, type NewPrayer, type PrayerRow, type Store } from '../functions/_shared/dailyPrayer.ts';
import library from '../../src/data/verse-library.json';
import versesFile from '../../src/data/verses.json';
import fallbacks from '../../src/data/fallback-prayers.json';
import type { Library } from '../functions/_shared/picker.ts';

const USER = 'user-1';
const TODAY = '2026-12-02';
const NOW = new Date('2026-12-02T13:00:00Z');

function memoryStore(opts: { aiCalls?: number } = {}) {
  const prayers: (PrayerRow & { user_id: string })[] = [];
  let aiCalls = opts.aiCalls ?? 0;
  const profile = { first_name: 'Ruth', children_names: ['Eli'], heart_categories: [] as string[] };
  const store: Store = {
    userFromToken: async (t) => (t === 'good-token' ? USER : null),
    findPrayer: async (u, d) => prayers.find((p) => p.user_id === u && p.prayer_date === d) ?? null,
    profile: async () => profile,
    rememberCategories: async (_u, c) => {
      profile.heart_categories = c;
    },
    history: async (u) => prayers.filter((p) => p.user_id === u),
    aiCallsSince: async () => aiCalls,
    logAiCalls: vi.fn(async (_u, kinds) => {
      aiCalls += kinds.length;
    }),
    insertPrayer: async (row: NewPrayer) => {
      const saved = { ...row, id: `p${prayers.length + 1}`, saved: false, rating: null, rating_note: null };
      prayers.push(saved);
      return saved;
    },
  };
  return { store, prayers, profile, aiCalls: () => aiCalls };
}

const goodDraft = {
  prayer: `Lord, ${Array.from({ length: 130 }, () => 'peace').join(' ')}. Amen.`,
  step: 'Drink a glass of water before breakfast.',
};

function fakeAi(over: Partial<NonNullable<Deps['ai']>> = {}) {
  return {
    write: vi.fn(async () => goodDraft),
    review: vi.fn(async () => ({ pass: true, problems: [] })),
    crisis: vi.fn(async () => false),
    ...over,
  };
}

function deps(store: Store, ai: Deps['ai']): Deps {
  return { store, ai, library: library as Library, verses: versesFile.verses, fallbacks, now: () => NOW };
}

const post = (body: unknown, token = 'good-token') =>
  new Request('https://x/daily-prayer', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

describe('daily-prayer function', () => {
  it('rejects requests without a valid session', async () => {
    const { store } = memoryStore();
    const res = await handleDailyPrayer(post({ date: TODAY }, 'bad'), deps(store, fakeAi()));
    expect(res.status).toBe(401);
  });

  it('rejects a date far from today', async () => {
    const { store } = memoryStore();
    const res = await handleDailyPrayer(post({ date: '2026-01-01', categories: ['fear'] }), deps(store, fakeAi()));
    expect(res.status).toBe(400);
  });

  it('writes, stores and returns an AI prayer with the verse text', async () => {
    const { store, prayers, profile } = memoryStore();
    const ai = fakeAi();
    const res = await handleDailyPrayer(post({ date: TODAY, categories: ['exhaustion'] }), deps(store, ai));
    const body = await res.json();
    expect(body.status).toBe('ok');
    expect(body.prayer.source).toBe('ai');
    expect(body.prayer.verse_category).toBe('exhaustion');
    expect(body.prayer.verse_text.length).toBeGreaterThan(10);
    expect(prayers).toHaveLength(1);
    expect(profile.heart_categories).toEqual(['exhaustion']); // pre-fills tomorrow
  });

  it('returns the same prayer if she asks again the same day (no new AI call)', async () => {
    const { store } = memoryStore();
    const ai = fakeAi();
    const first = await (await handleDailyPrayer(post({ date: TODAY, categories: ['fear'] }), deps(store, ai))).json();
    const second = await (await handleDailyPrayer(post({ date: TODAY, categories: ['money'] }), deps(store, ai))).json();
    expect(second.prayer.id).toBe(first.prayer.id);
    expect(ai.write).toHaveBeenCalledTimes(1);
  });

  it('stops for a crisis in her words, without calling the AI or storing anything', async () => {
    const { store, prayers } = memoryStore();
    const ai = fakeAi();
    const body = await (await handleDailyPrayer(post({ date: TODAY, categories: ['fear'], note: 'I want to die' }), deps(store, ai))).json();
    expect(body).toEqual({ status: 'crisis' });
    expect(ai.write).not.toHaveBeenCalled();
    expect(prayers).toHaveLength(0);
  });

  it('stops for a crisis the AI screen notices', async () => {
    const { store, prayers } = memoryStore();
    const ai = fakeAi({ crisis: vi.fn(async () => true) });
    const body = await (await handleDailyPrayer(post({ date: TODAY, categories: ['fear'], note: 'I just want it all to stop' }), deps(store, ai))).json();
    expect(body.status).toBe('crisis');
    expect(prayers).toHaveLength(0);
  });

  it('never stores her typed sentence', async () => {
    const { store, prayers } = memoryStore();
    await handleDailyPrayer(post({ date: TODAY, categories: ['money'], note: 'Rent is due Friday' }), deps(store, fakeAi()));
    expect(JSON.stringify(prayers)).not.toContain('Rent is due Friday');
  });

  it('uses a pre-written prayer for her category when the AI is unavailable', async () => {
    const { store } = memoryStore();
    const body = await (await handleDailyPrayer(post({ date: TODAY, categories: ['kids'] }), deps(store, null))).json();
    expect(body.prayer.source).toBe('fallback');
    expect(body.prayer.verse_category).toBe('kids');
    expect(fallbacks.map((f) => f.prayer)).toContain(body.prayer.prayer);
  });

  it('uses a pre-written prayer after the review fails twice', async () => {
    const { store } = memoryStore();
    const ai = fakeAi({ review: vi.fn(async () => ({ pass: false, problems: ['preachy'] })) });
    const body = await (await handleDailyPrayer(post({ date: TODAY, categories: ['fear'] }), deps(store, ai))).json();
    expect(body.prayer.source).toBe('fallback');
    expect(ai.write).toHaveBeenCalledTimes(2);
  });

  it('respects the daily AI limit', async () => {
    const { store } = memoryStore({ aiCalls: 20 });
    const ai = fakeAi();
    const body = await (await handleDailyPrayer(post({ date: TODAY, categories: ['fear'] }), deps(store, ai))).json();
    expect(body.prayer.source).toBe('fallback');
    expect(ai.write).not.toHaveBeenCalled();
  });

  it('records each AI request for rate limiting', async () => {
    const { store, aiCalls } = memoryStore();
    await handleDailyPrayer(post({ date: TODAY, categories: ['fear'], note: 'Long week' }), deps(store, fakeAi()));
    expect(aiCalls()).toBe(3); // crisis screen + write + review
  });

  it('marks celebration days', async () => {
    const { store } = memoryStore();
    const body = await (await handleDailyPrayer(post({ date: TODAY, categories: ['win'] }), deps(store, fakeAi()))).json();
    expect(body.prayer.celebration).toBe(true);
  });
});
