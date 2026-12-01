import { vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Profile } from '../lib/profile';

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
};

export const USER_ID = '00000000-0000-4000-8000-0000000000aa';

/** A tiny stand-in for the Supabase client, enough for the screens under test. */
export function fakeSupabase(
  opts: {
    signedIn?: boolean;
    profile?: Partial<Profile> | null;
    prayers?: PrayerRowFake[];
    /** What the daily-prayer function returns: a body, or an Error to simulate failure. */
    invokeResult?: unknown;
  } = {},
) {
  const prayers: PrayerRowFake[] = opts.prayers ? [...opts.prayers] : [];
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

  const invoke = vi.fn(async () => {
    if (opts.invokeResult instanceof Error) return { data: null, error: opts.invokeResult };
    return { data: opts.invokeResult ?? null, error: null };
  });

  const client = {
    auth: {
      getSession: vi.fn(async () => ({ data: { session } })),
      onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: () => {} } } })),
      signInWithOtp: vi.fn(async () => ({ error: null })),
      verifyOtp: vi.fn(async () => ({ error: null })),
      signOut: vi.fn(async () => ({ error: null })),
    },
    from: vi.fn((table: string) => (table === 'prayers' ? prayersTable : profilesTable)),
    functions: { invoke },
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
  const prayersTable = {
    select: () => ({
      eq: () => ({
        eq: (col: string, val: unknown) => ({
          maybeSingle: async () => ({ data: prayers.find((p) => (p as Record<string, unknown>)[col] === val) ?? null, error: null }),
          order: async () => ({ data: prayers.filter((p) => (p as Record<string, unknown>)[col] === val), error: null }),
        }),
      }),
    }),
    update: prayerUpdate,
  };

  return {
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
