import { describe, expect, it, vi } from 'vitest';
import { handleDailyPrayer, safely, type Deps, type NewPrayer, type PrayerRow, type Store } from '../functions/_shared/dailyPrayer.ts';
import library from '../../src/data/verse-library.json';
import versesFile from '../../src/data/verses.json';
import fallbacks from '../../src/data/fallback-prayers.json';
import type { Library } from '../functions/_shared/picker.ts';

const USER = 'user-1';
const TODAY = '2026-12-02';
const NOW = new Date('2026-12-02T13:00:00Z');

function memoryStore(
  opts: { aiCalls?: number; personalization?: boolean; consent?: boolean; journal?: { body: string; locked?: boolean }[]; status?: string | null; priorPrayers?: number } = {},
) {
  const prayers: (PrayerRow & { user_id: string })[] = [];
  let aiCalls = opts.aiCalls ?? 0;
  const profile = { first_name: 'Ruth', children_names: ['Eli'], heart_categories: [] as string[], personalization_enabled: opts.personalization ?? false, health_consent_at: opts.consent === false ? null : '2026-12-01T00:00:00Z' };
  // Mirrors personalization_journal(): nothing unless personalization is on, never locked entries.
  const journalForPersonalization = vi.fn(async () =>
    profile.personalization_enabled ? (opts.journal ?? []).filter((e) => !e.locked).map((e) => e.body) : [],
  );
  const store: Store = {
    userFromToken: async (t) => (t === 'good-token' ? USER : null),
    findPrayer: async (u, d) => prayers.find((p) => p.user_id === u && p.prayer_date === d) ?? null,
    profile: async () => profile,
    journalForPersonalization,
    membership: async () => ({ status: opts.status ?? null, prayersCount: (opts.priorPrayers ?? 0) + prayers.length }),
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
  return { store, prayers, profile, aiCalls: () => aiCalls, journalForPersonalization };
}

const goodDraft = {
  prayer: `Lord, ${Array.from({ length: 130 }, () => 'peace').join(' ')}. Amen.`,
  step: 'Drink a glass of water before breakfast.',
};

function fakeAi(over: Partial<NonNullable<Deps['ai']>> = {}) {
  return {
    write: vi.fn(async () => goodDraft),
    review: vi.fn(async () => ({ pass: true, problems: [] })),
    safety: vi.fn(async (): Promise<0 | 1 | 2> => 0),
    themes: vi.fn(async () => ['worry about work']),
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

  it('Level 2 in her words: pauses for the support screen, writes no prayer and stores nothing', async () => {
    const { store, prayers } = memoryStore();
    const ai = fakeAi({ safety: vi.fn(async (): Promise<0 | 1 | 2> => 2) });
    const body = await (await handleDailyPrayer(post({ date: TODAY, categories: ['fear'], note: 'I want to die' }), deps(store, ai))).json();
    expect(body).toEqual({ status: 'crisis' });
    expect(ai.write).not.toHaveBeenCalled();
    expect(prayers).toHaveLength(0);
  });

  it('Level 2 still pauses when the safety model is down (clear phrases decide)', async () => {
    const { store, prayers } = memoryStore();
    const ai = fakeAi({ safety: vi.fn(async () => Promise.reject(new Error('down'))) });
    const body = await (await handleDailyPrayer(post({ date: TODAY, categories: ['fear'], note: 'I want to die' }), deps(store, ai))).json();
    expect(body.status).toBe('crisis');
    expect(prayers).toHaveLength(0);
  });

  it('Level 0 ("this laundry is killing me"): a normal prayer, no support line', async () => {
    const { store } = memoryStore();
    const ai = fakeAi();
    const body = await (await handleDailyPrayer(post({ date: TODAY, categories: ['exhaustion'], note: 'This laundry is killing me' }), deps(store, ai))).json();
    expect(ai.safety).toHaveBeenCalledWith('This laundry is killing me');
    expect(body.status).toBe('ok');
    expect(body.prayer.safety_level).toBe(0);
  });

  it('everyday words are never sent to the safety model', async () => {
    const { store } = memoryStore();
    const ai = fakeAi();
    const body = await (await handleDailyPrayer(post({ date: TODAY, categories: ['exhaustion'], note: 'So tired today' }), deps(store, ai))).json();
    expect(ai.safety).not.toHaveBeenCalled();
    expect(body.prayer.safety_level).toBe(0);
  });

  it('Level 1: the normal prayer, marked for the quiet line', async () => {
    const { store, prayers } = memoryStore();
    const ai = fakeAi({ safety: vi.fn(async (): Promise<0 | 1 | 2> => 1) });
    const body = await (await handleDailyPrayer(post({ date: TODAY, categories: ['fear'], note: 'What is the point' }), deps(store, ai))).json();
    expect(body.status).toBe('ok');
    expect(body.prayer.safety_level).toBe(1);
    expect(prayers[0].safety_level).toBe(1);
  });

  it('no sentence: no safety level at all', async () => {
    const { store } = memoryStore();
    const body = await (await handleDailyPrayer(post({ date: TODAY, categories: ['fear'] }), deps(store, fakeAi()))).json();
    expect(body.prayer.safety_level).toBeNull();
  });

  it('never logs the safety check against her account', async () => {
    const m = memoryStore();
    await handleDailyPrayer(post({ date: TODAY, categories: ['fear'], note: 'This laundry is killing me' }), deps(m.store, fakeAi()));
    for (const call of vi.mocked(m.store.logAiCalls).mock.calls) expect(call[1]).not.toContain('crisis');
  });

  it('without her consent, her typed sentence is not used or checked', async () => {
    const { store } = memoryStore({ consent: false });
    const ai = fakeAi();
    const body = await (await handleDailyPrayer(post({ date: TODAY, categories: ['fear'], note: 'I want to die' }), deps(store, ai))).json();
    expect(body.status).toBe('ok');
    expect(ai.safety).not.toHaveBeenCalled();
    expect(JSON.stringify(vi.mocked(ai.write).mock.calls)).not.toContain('I want to die');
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
    expect(aiCalls()).toBe(2); // write + review (the safety check is never logged)
  });

  it('marks celebration days', async () => {
    const { store } = memoryStore();
    const body = await (await handleDailyPrayer(post({ date: TODAY, categories: ['win'] }), deps(store, fakeAi()))).json();
    expect(body.prayer.celebration).toBe(true);
  });

  describe('journal personalization', () => {
    it('does not read the journal at all while personalization is off', async () => {
      const m = memoryStore({ personalization: false, journal: [{ body: 'Hard week at work' }] });
      const ai = fakeAi();
      await handleDailyPrayer(post({ date: TODAY, categories: ['fear'] }), deps(m.store, ai));
      expect(m.journalForPersonalization).not.toHaveBeenCalled();
      expect(ai.themes).not.toHaveBeenCalled();
    });

    it('passes only broad themes (never her words) to the prayer writer', async () => {
      const m = memoryStore({ personalization: true, journal: [{ body: 'My manager yelled at me in front of Sam on Tuesday' }] });
      const ai = fakeAi();
      await handleDailyPrayer(post({ date: TODAY, categories: ['fear'] }), deps(m.store, ai));
      expect(ai.themes).toHaveBeenCalledWith(['My manager yelled at me in front of Sam on Tuesday']);
      const input = vi.mocked(ai.write).mock.calls[0][0];
      expect(input.themes).toEqual(['worry about work']);
      expect(JSON.stringify(input)).not.toContain('manager');
    });

    it('never sends a locked entry to the AI', async () => {
      const m = memoryStore({ personalization: true, journal: [{ body: 'open entry' }, { body: 'LOCKED secret', locked: true }] });
      const ai = fakeAi();
      await handleDailyPrayer(post({ date: TODAY, categories: ['fear'] }), deps(m.store, ai));
      expect(ai.themes).toHaveBeenCalledWith(['open entry']);
      for (const call of [...vi.mocked(ai.themes).mock.calls, ...vi.mocked(ai.write).mock.calls, ...vi.mocked(ai.review).mock.calls]) {
        expect(JSON.stringify(call)).not.toContain('LOCKED secret');
      }
    });

    it('journal entries are not screened again here (each had its own safety check when saved)', async () => {
      const m = memoryStore({ personalization: true, journal: [{ body: 'Some nights I want to die' }] });
      const ai = fakeAi();
      const body = await (await handleDailyPrayer(post({ date: TODAY, categories: ['fear'] }), deps(m.store, ai))).json();
      expect(body.status).toBe('ok');
      expect(ai.safety).not.toHaveBeenCalled();
    });

    it('still writes the prayer if the theme reader is unavailable', async () => {
      const m = memoryStore({ personalization: true, journal: [{ body: 'Tired' }] });
      const ai = fakeAi({ themes: vi.fn(async () => Promise.reject(new Error('down'))) });
      const body = await (await handleDailyPrayer(post({ date: TODAY, categories: ['fear'] }), deps(m.store, ai))).json();
      expect(body.prayer.source).toBe('ai');
      expect(vi.mocked(ai.write).mock.calls[0][0].themes).toEqual([]);
    });
  });

  it('answers an unexpected error with JSON and CORS headers, logging no request content', async () => {
    const { store } = memoryStore();
    store.findPrayer = async () => {
      throw Object.assign(new Error('db down'), { code: 'PGRST000' });
    };
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const cors = { 'Access-Control-Allow-Origin': 'https://scepter-mom-app.github.io' };
    const res = await safely(cors, () => handleDailyPrayer(post({ date: TODAY, categories: ['fear'], note: 'my secret words' }), deps(store, fakeAi()), cors));
    expect(res.status).toBe(500);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('https://scepter-mom-app.github.io');
    expect(await res.json()).toEqual({ error: 'server', code: 'PGRST000' });
    expect(JSON.stringify(log.mock.calls)).not.toContain('my secret words');
    log.mockRestore();
  });

  describe('membership', () => {
    it('gives her first 3 prayers free', async () => {
      const { store } = memoryStore({ priorPrayers: 2 });
      const body = await (await handleDailyPrayer(post({ date: TODAY, categories: ['fear'] }), deps(store, fakeAi()))).json();
      expect(body.status).toBe('ok');
    });

    it('shows the paywall for a 4th prayer without a membership, without calling the AI', async () => {
      const { store } = memoryStore({ priorPrayers: 3 });
      const ai = fakeAi();
      const body = await (await handleDailyPrayer(post({ date: TODAY, categories: ['fear'] }), deps(store, ai))).json();
      expect(body).toEqual({ status: 'paywall' });
      expect(ai.write).not.toHaveBeenCalled();
    });

    it.each(['trialing', 'active', 'past_due'])('keeps praying with a %s membership', async (status) => {
      const { store } = memoryStore({ priorPrayers: 50, status });
      const body = await (await handleDailyPrayer(post({ date: TODAY, categories: ['fear'] }), deps(store, fakeAi()))).json();
      expect(body.status).toBe('ok');
    });

    it.each(['canceled', 'unpaid', 'incomplete'])('shows the paywall when the membership is %s', async (status) => {
      const { store } = memoryStore({ priorPrayers: 10, status });
      const body = await (await handleDailyPrayer(post({ date: TODAY, categories: ['fear'] }), deps(store, fakeAi()))).json();
      expect(body.status).toBe('paywall');
    });

    it('still shows today’s prayer if she already has it, even after the free ones', async () => {
      const m = memoryStore({ priorPrayers: 2 });
      const first = await (await handleDailyPrayer(post({ date: TODAY, categories: ['fear'] }), deps(m.store, fakeAi()))).json();
      const again = await (await handleDailyPrayer(post({ date: TODAY, categories: ['fear'] }), deps(m.store, fakeAi()))).json();
      expect(again.prayer.id).toBe(first.prayer.id);
    });

    it('runs the safety check before the paywall', async () => {
      const { store } = memoryStore({ priorPrayers: 10 });
      const ai = fakeAi({ safety: vi.fn(async (): Promise<0 | 1 | 2> => 2) });
      const body = await (await handleDailyPrayer(post({ date: TODAY, categories: ['fear'], note: 'I want to die' }), deps(store, ai))).json();
      expect(body.status).toBe('crisis');
    });
  });
});
