import { vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Profile } from '../lib/profile';
import notesFile from '../data/verse-notes.json';

export type JournalRowFake = {
  id: string;
  entry_date: string;
  prompt: string | null;
  verse_ref: string | null;
  body: string;
  locked: boolean;
  highlights: [number, number][];
  answered_at: string | null;
  answered_note: string | null;
  safety_level?: 0 | 1 | 2 | null;
  mode?: 'today' | 'story' | 'free';
  kind?: 'ask' | 'thank' | null;
  linger_word?: string | null;
  categories?: string[];
  sections?: { key: string; prompt: string; length: number }[] | null;
  created_at?: string;
};

export type WordRowFake = { id: string; word: string; verse_ref: string; entry_id: string | null; created_at: string };
export type RequestRowFake = { id: string; body: string; entry_id: string | null; answered_at: string | null; answered_note: string | null; created_at: string };

type Row = Record<string, unknown>;

/**
 * A small query over an in-memory table: eq / not(col, 'is', null) / order / limit / range,
 * finished by maybeSingle() or by awaiting it.
 */
function query<T>(rows: T[], range?: (from: number, to: number) => void) {
  let out = [...rows] as Row[];
  const sorts: { col: string; asc: boolean }[] = [];
  const done = () => {
    const sorted = [...out];
    sorted.sort((a, b) => {
      for (const { col, asc } of sorts) {
        const c = String(a[col] ?? '').localeCompare(String(b[col] ?? ''));
        if (c) return asc ? c : -c;
      }
      return 0;
    });
    return sorted as T[];
  };
  const q = {
    eq(col: string, val: unknown) {
      // user_id is not kept on fake rows: every row is hers.
      if (col !== 'user_id') out = out.filter((r) => r[col] === val);
      return q;
    },
    not(col: string) {
      out = out.filter((r) => r[col] != null);
      return q;
    },
    gte(col: string, val: string) {
      out = out.filter((r) => String(r[col] ?? '') >= val);
      return q;
    },
    lte(col: string, val: string) {
      out = out.filter((r) => String(r[col] ?? '') <= val);
      return q;
    },
    order(col: string, o?: { ascending?: boolean }) {
      sorts.push({ col, asc: o?.ascending ?? true });
      return q;
    },
    limit: async (n: number) => ({ data: done().slice(0, n), error: null }),
    range: async (from: number, to: number) => {
      range?.(from, to);
      return { data: done().slice(from, to + 1), error: null };
    },
    maybeSingle: async () => ({ data: done()[0] ?? null, error: null }),
    then: (resolve: (v: { data: T[]; error: null }) => void) => resolve({ data: done(), error: null }),
  };
  return q;
}

/** insert / update(patch).eq(id) / delete().eq(id) on an in-memory table. */
function writable<T extends { id: string }>(rows: T[], prefix: string, defaults: () => Partial<T>) {
  const insert = vi.fn((row: Row) => {
    const { user_id: _u, ...rest } = row;
    const saved = { id: `${prefix}${rows.length + 1}`, created_at: new Date().toISOString(), ...defaults(), ...rest } as unknown as T;
    rows.push(saved);
    const result = { data: saved, error: null };
    return { select: () => ({ single: async () => result }), then: (r: (v: { error: null }) => void) => r({ error: null }) };
  });
  const update = vi.fn((patch: Partial<T>) => ({
    eq: (_c: string, id: string) => {
      const i = rows.findIndex((e) => e.id === id);
      if (i >= 0) rows[i] = { ...rows[i], ...patch };
      const result = { data: rows[i], error: null };
      return { select: () => ({ single: async () => result }), then: (r: (v: { error: null }) => void) => r({ error: null }) };
    },
  }));
  const remove = vi.fn(() => ({
    eq: async (_c: string, id: string) => {
      const i = rows.findIndex((e) => e.id === id);
      if (i >= 0) rows.splice(i, 1);
      return { error: null };
    },
  }));
  return { insert, update, delete: remove, select: () => query(rows) };
}

/** A stored prayer row as the database returns it (no verse_text). */
export type PrayerRowFake = {
  id: string;
  prayer_date: string;
  categories: string[];
  verse_category: string;
  verse_ref: string;
  prayer: string;
  step: string;
  source: 'ai' | 'fallback';
  celebration: boolean;
  saved: boolean;
  rating: -1 | 1 | null;
  rating_note: string | null;
  answered_at?: string | null;
  answered_note?: string | null;
  safety_level?: 0 | 1 | null;
};

export const USER_ID = '00000000-0000-4000-8000-0000000000aa';

/** A tiny stand-in for the Supabase client, enough for the screens under test. */
export function fakeSupabase(
  opts: {
    signedIn?: boolean;
    profile?: Partial<Profile> | null;
    prayers?: PrayerRowFake[];
    journal?: JournalRowFake[];
    words?: WordRowFake[];
    requests?: RequestRowFake[];
    /** What the journal-prompts function returns (default: unavailable, so the library is used). */
    journalPromptsResult?: unknown;
    /** What the daily-prayer function returns: a body, or an Error to simulate failure. */
    invokeResult?: unknown;
    /** Admin › Safety test report (safety-check, action 'eval'). */
    safetyEvalResult?: unknown;
    /** Her subscriptions row, if any. */
    subscription?: Record<string, unknown> | null;
    /** What the billing function returns (default: a Stripe URL), or an Error with a status. */
    billingResult?: unknown;
    /** Level the safety-check function returns (default 0), or an Error to simulate failure. */
    safetyResult?: 0 | 1 | 2 | Error;
    /** Founding places left (default 500). */
    foundingSpotsLeft?: number;
    /** Her stored weekly look-backs. */
    recaps?: Record<string, unknown>[];
    /** What the weekly-recap function returns (default: { recap: null, reason: 'quiet' }), or an Error. */
    recapResult?: unknown;
    /** Her free year from a gift or church code (code_memberships row), if any. */
    codeYear?: Record<string, unknown> | null;
    /** What the gift function returns (default: a Stripe URL), or an Error. */
    giftResult?: unknown;
    /** Her saved wisdom rows. */
    wisdomSaved?: Record<string, unknown>[];
    /** What the wisdom function returns, or an Error (with an optional context status). */
    wisdomResult?: unknown;
    /** What the "reminders" function returns for { action: "key" }. */
    remindersResult?: unknown;
    /** Verses Barbara removed / categories she approved (Milestone 10). */
    verseRemovals?: { category: string; ref: string }[];
    /** Approved verses with their line; default: every verse approved with its current line. */
    verseApprovals?: { ref: string; note: string }[];
    /** Results for other database functions by name (redeem_code, is_admin, church_batches…), or an Error. */
    rpcResults?: Record<string, unknown>;
    /** Emergency switches (app_switches); both off unless given. */
    switches?: { ai_off?: boolean; maintenance?: boolean };
  } = {},
) {
  const prayers: PrayerRowFake[] = opts.prayers ? [...opts.prayers] : [];
  const journal: JournalRowFake[] = opts.journal ? [...opts.journal] : [];
  const words: WordRowFake[] = opts.words ? [...opts.words] : [];
  const requests: RequestRowFake[] = opts.requests ? [...opts.requests] : [];
  const wordsTable = writable(words, 'w', () => ({ entry_id: null }));
  const requestsTable = writable(requests, 'r', () => ({ entry_id: null, answered_at: null, answered_note: null }));
  let profile: Profile | null =
    opts.profile === null
      ? null
      : {
          id: USER_ID,
          first_name: null,
          heart_categories: [],
          children_names: [],
          reminder_time: '06:30:00',
          timezone: 'America/Chicago',
          personalization_enabled: false,
          onboarded_at: null,
          age_confirmed_at: '2026-12-01T00:00:00Z',
          health_consent_at: '2026-12-01T00:00:00Z',
          health_consent_version: 'health-2026-12-02',
          ...opts.profile,
        };
  const session = opts.signedIn ? { user: { id: USER_ID } } : null;

  // Like the real database, an upsert is refused (it would rewrite the id).
  const upsert = vi.fn(() => ({
    select: () => ({ single: async () => ({ data: null, error: { message: 'permission denied for table profiles' } }) }),
  }));
  const update = vi.fn((row: Partial<Profile>) => {
    if (profile) profile = { ...profile, ...row };
    const result = async (): Promise<{ data: Profile | null; error: { code?: string; message: string } | null }> => ({
      data: profile,
      error: null,
    });
    return { eq: () => ({ select: () => ({ single: result, maybeSingle: result }) }) };
  });
  const insert = vi.fn((row: Partial<Profile>) => {
    profile = { ...(row as Profile) };
    return { select: () => ({ single: async () => ({ data: profile, error: null }) }) };
  });

  const invoke = vi.fn(async (name: string, args?: unknown) => {
    const action = (args as { body?: { action?: string } } | undefined)?.body?.action;
    const result =
      name === 'billing'
        ? (opts.billingResult ?? { url: 'https://checkout.stripe.com/test' })
        : name === 'wisdom'
          ? (opts.wisdomResult ?? new Error('unavailable'))
        : name === 'reminders'
          ? action === 'test'
            ? { sent: 1 }
            : (opts.remindersResult ?? { publicKey: 'B' + 'A'.repeat(86) })
        : name === 'gift'
          ? (opts.giftResult ?? { url: 'https://checkout.stripe.com/gift' })
        : name === 'safety-check' && action === 'eval'
          ? (opts.safetyEvalResult ?? new Error('unavailable'))
        : name === 'safety-check'
          ? opts.safetyResult instanceof Error
            ? opts.safetyResult
            : { level: opts.safetyResult ?? 0 }
          : name === 'journal-prompts'
            ? (opts.journalPromptsResult ?? new Error('unavailable'))
            : name === 'weekly-recap'
              ? (opts.recapResult ?? { recap: null, reason: 'quiet' })
              : opts.invokeResult;
    if (result instanceof Error) return { data: null, error: result };
    return { data: result ?? null, error: null };
  });

  const client = {
    auth: {
      getSession: vi.fn(async () => ({ data: { session } })),
      onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: () => {} } } })),
      signInWithOtp: vi.fn(async () => ({ error: null })),
      verifyOtp: vi.fn(async () => ({ error: null })),
      signOut: vi.fn(async () => ({ error: null })),
    },
    from: vi.fn((table: string) =>
      table === 'prayers'
        ? prayersTable
        : table === 'journal_entries'
          ? journalTable
          : table === 'highlighted_words'
            ? wordsTable
            : table === 'prayer_requests'
              ? requestsTable
              : table === 'subscriptions'
                ? subscriptionsTable
                : table === 'weekly_recaps'
                  ? recapsTable
                  : table === 'code_memberships'
                    ? codeYearTable
                    : table === 'wisdom_saved'
                    ? wisdomTable
                    : table === 'push_subscriptions'
                    ? pushTable
                    : table === 'app_switches'
                    ? { select: () => query([{ id: 1, ai_off: false, maintenance: false, ...(opts.switches ?? {}) }]) }
                    : table === 'verse_removals'
                    ? { select: async () => ({ data: opts.verseRemovals ?? [], error: null }) }
                    : table === 'verse_approvals'
                    ? {
                        select: async () => ({
                          data: opts.verseApprovals ?? Object.entries(notesFile.notes).map(([ref, note]) => ({ ref, note })),
                          error: null,
                        }),
                      }
                    : profilesTable,
    ),
    functions: { invoke },
    rpc: vi.fn(async (fn: string, _args?: unknown) => {
      if (fn === 'founding_spots_left') return { data: opts.foundingSpotsLeft ?? 500, error: null };
      if (opts.rpcResults && fn in opts.rpcResults) {
        const v = opts.rpcResults[fn];
        return v instanceof Error ? { data: null, error: v } : { data: typeof v === 'function' ? (v as (a: unknown) => unknown)(_args) : v, error: null };
      }
      return fn === 'is_admin' ? { data: false, error: null } : { data: null, error: { message: 'unknown' } };
    }),
  };
  const wisdomRows = (opts.wisdomSaved ? [...opts.wisdomSaved] : []) as ({ id: string } & Record<string, unknown>)[];
  const wisdomTable = writable(wisdomRows, 'ws', () => ({}));
  const pushRows = [] as ({ id: string } & Record<string, unknown>)[];
  const pushTable = writable(pushRows, 'ps', () => ({}));
  const codeYearTable = {
    select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: opts.codeYear ?? null, error: null }) }) }),
  };

  const profilesTable = {
    select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: profile, error: null }) }) }),
    upsert,
    update,
    insert,
  };

  // prayers: select(...).eq(user).eq(date|saved).maybeSingle() / .order(); update(patch).eq(id)
  const prayerUpdate = vi.fn((patch: Partial<PrayerRowFake>) => ({
    eq: async (_col: string, id: string) => {
      const i = prayers.findIndex((p) => p.id === id);
      if (i >= 0) prayers[i] = { ...prayers[i], ...patch };
      return { error: null };
    },
  }));
  const subscriptionsTable = {
    select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: opts.subscription ?? null, error: null }) }) }),
  };
  const prayersTable = {
    select: (_cols?: string, o?: { count?: string }) =>
      o?.count
        ? // select('id', { count: 'exact', head: true }).eq('user_id', id) is awaited directly
          { eq: () => ({ then: (resolve: (v: { count: number; error: null }) => void) => resolve({ count: prayers.length, error: null }) }) }
        : query(prayers),
    update: prayerUpdate,
  };

  // weekly_recaps: select(...).eq().eq().maybeSingle() / .order(); update({ seen_pages }).eq(user).eq(week)
  const recaps: Record<string, unknown>[] = opts.recaps ? [...opts.recaps] : [];
  const recapUpdate = vi.fn((patch: Record<string, unknown>) => ({
    eq: () => ({
      eq: async (_c: string, week: string) => {
        const i = recaps.findIndex((r) => r.week_start === week);
        if (i >= 0) recaps[i] = { ...recaps[i], ...patch };
        return { error: null };
      },
    }),
  }));
  const recapsTable = { select: () => query(recaps), update: recapUpdate };

  // journal_entries: the chains used by src/lib/journal.ts and journalExport.ts
  let seq = 0;
  const journalTableW = writable(journal, 'j', () => ({
    highlights: [],
    answered_at: null,
    answered_note: null,
    prompt: null,
    verse_ref: null,
    body: '',
    locked: false,
    entry_date: '',
    // Strictly increasing, so "newest first" is stable within a test.
    created_at: new Date(Date.UTC(2026, 11, 2, 12, 0, seq++)).toISOString(),
  }));
  const journalInsert = journalTableW.insert;
  const journalUpdate = journalTableW.update;
  const journalDelete = journalTableW.delete;
  const range = vi.fn();
  const journalTable = { ...journalTableW, select: () => query(journal, range) };

  return {
    journal,
    journalInsert,
    journalUpdate,
    journalDelete,
    journalRange: range,
    words,
    requests,
    wordsInsert: wordsTable.insert,
    requestsInsert: requestsTable.insert,
    client: client as unknown as SupabaseClient,
    raw: client,
    upsert,
    update,
    insert,
    invoke,
    prayerUpdate,
    prayers,
    recaps,
    recapUpdate,
    getProfile: () => profile,
    wisdomRows,
    wisdomInsert: wisdomTable.insert,
    pushRows,
    pushInsert: pushTable.insert,
    pushDelete: pushTable.delete,
    wisdomDelete: wisdomTable.delete,
  };
}
