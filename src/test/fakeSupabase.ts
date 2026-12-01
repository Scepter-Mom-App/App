import { vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Profile } from '../lib/profile';

export const USER_ID = '00000000-0000-4000-8000-0000000000aa';

/** A tiny stand-in for the Supabase client, enough for the screens under test. */
export function fakeSupabase(opts: { signedIn?: boolean; profile?: Partial<Profile> | null } = {}) {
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

  const client = {
    auth: {
      getSession: vi.fn(async () => ({ data: { session } })),
      onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: () => {} } } })),
      signInWithOtp: vi.fn(async () => ({ error: null })),
      verifyOtp: vi.fn(async () => ({ error: null })),
      signOut: vi.fn(async () => ({ error: null })),
    },
    from: vi.fn(() => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: profile, error: null }) }) }),
      upsert,
      update,
      insert,
    })),
  };

  return { client: client as unknown as SupabaseClient, raw: client, upsert, update, insert, getProfile: () => profile };
}
