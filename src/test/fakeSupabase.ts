import { vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Profile } from '../lib/profile';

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
};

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
    /** What the daily-prayer function returns: a body, or an Error to simulate failure. */
    invokeResult?: unknown;
    /** Her subscriptions row, if any. */
    subscription?: Record<string, unknown> | null;
    /** What the billing function returns (default: a Stripe URL), or an Error with a status. */
    billingResult?: unknown;
    /** Level the safety-check function returns (default 0), or an Error to simulate failure. */
    safetyResult?: 0 | 1 | 2 | Error;
    /** Founding places left (default 500). */
    foundingSpotsLeft?: number;
  } = {},
) {
  const prayers: PrayerRowFake[] = opts.prayers ? [...opts.prayers] : [];
  const journal: JournalRowFake[] = opts.journal ? [...opts.journal] : [];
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

  const invoke = vi.fn(async (name: string, _args?: unknown) => {
    const result =
      name === 'billing'
        ? (opts.billingResult ?? { url: 'https://checkout.stripe.com/test' })
        : name === 'safety-check'
          ? opts.safetyResult instanceof Error
            ? opts.safetyResult
            : { level: opts.safetyResult ?? 0 }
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
      table === 'prayers' ? prayersTable : table === 'journal_entries' ? journalTable : table === 'subscriptions' ? subscriptionsTable : profilesTable,
    ),
    functions: { invoke },
    rpc: vi.fn(async (fn: string) => (fn === 'founding_spots_left' ? { data: opts.foundingSpotsLeft ?? 500, error: null } : { data: null, error: { message: 'unknown' } })),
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
    select: () => ({
      eq: () => ({
        // select('id', { count: 'exact', head: true }).eq('user_id', id) is awaited directly
        then: (resolve: (v: { count: number; error: null }) => void) => resolve({ count: prayers.length, error: null }),
        eq: (col: string, val: unknown) => ({
          maybeSingle: async () => ({ data: prayers.find((p) => (p as Record<string, unknown>)[col] === val) ?? null, error: null }),
          order: async () => ({ data: prayers.filter((p) => (p as Record<string, unknown>)[col] === val), error: null }),
        }),
        not: () => ({ order: async () => ({ data: prayers.filter((p) => (p as Record<string, unknown>).answered_at), error: null }) }),
      }),
    }),
    update: prayerUpdate,
  };

  // journal_entries: the chains used by src/lib/journal.ts
  const journalInsert = vi.fn((row: Partial<JournalRowFake> & { user_id: string }) => {
    const { user_id: _u, ...rest } = row;
    const saved: JournalRowFake = { id: `j${journal.length + 1}`, highlights: [], answered_at: null, answered_note: null, prompt: null, verse_ref: null, body: '', locked: false, entry_date: '', ...rest };
    journal.push(saved);
    return { select: () => ({ single: async () => ({ data: saved, error: null }) }) };
  });
  const journalUpdate = vi.fn((patch: Partial<JournalRowFake>) => ({
    eq: (_c: string, id: string) => {
      const i = journal.findIndex((e) => e.id === id);
      if (i >= 0) journal[i] = { ...journal[i], ...patch };
      return { select: () => ({ single: async () => ({ data: journal[i], error: null }) }) };
    },
  }));
  const journalDelete = vi.fn(() => ({
    eq: async (_c: string, id: string) => {
      const i = journal.findIndex((e) => e.id === id);
      if (i >= 0) journal.splice(i, 1);
      return { error: null };
    },
  }));
  const byDateDesc = (a: JournalRowFake, b: JournalRowFake) => b.entry_date.localeCompare(a.entry_date);
  const journalTable = {
    select: () => ({
      eq: () => ({
        eq: (_c: string, date: string) => ({ maybeSingle: async () => ({ data: journal.find((e) => e.entry_date === date) ?? null, error: null }) }),
        order: () => ({
          limit: async () => ({ data: [...journal].sort(byDateDesc), error: null }),
          range: vi.fn(async (from: number, to: number) => ({ data: [...journal].sort(byDateDesc).reverse().slice(from, to + 1), error: null })),
        }),
        not: () => ({ order: async () => ({ data: journal.filter((e) => e.answered_at), error: null }) }),
      }),
    }),
    insert: journalInsert,
    update: journalUpdate,
    delete: journalDelete,
  };

  return {
    journal,
    journalInsert,
    journalUpdate,
    journalDelete,
    client: client as unknown as SupabaseClient,
    raw: client,
    upsert,
    update,
    insert,
    invoke,
    prayerUpdate,
    prayers,
    getProfile: () => profile,
  };
}
