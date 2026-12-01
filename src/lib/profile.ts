import type { SupabaseClient } from '@supabase/supabase-js';

export type Profile = {
  id: string;
  first_name: string | null;
  heart_categories: string[];
  children_names: string[];
  reminder_time: string; // "06:30:00"
  timezone: string;
  personalization_enabled: boolean;
  onboarded_at: string | null;
};

const COLUMNS = 'id, first_name, heart_categories, children_names, reminder_time, timezone, personalization_enabled, onboarded_at';

export async function fetchProfile(client: SupabaseClient, userId: string): Promise<Profile | null> {
  const { data, error } = await client.from('profiles').select(COLUMNS).eq('id', userId).maybeSingle();
  if (error) throw error;
  return data as Profile | null;
}

export type OnboardingAnswers = {
  first_name: string;
  heart_categories: string[];
  children_names: string[];
  reminder_time: string; // "HH:MM"
  timezone: string;
  personalization_enabled: boolean;
};

/** The exact fields onboarding writes. Exported so the database test can run the same update. */
export function onboardingRow(answers: OnboardingAnswers, now: Date = new Date()) {
  return { ...answers, onboarded_at: now.toISOString() };
}

/**
 * Saves onboarding answers and marks onboarding complete.
 *
 * Her profile row is created by the database the moment she signs up, so this is an
 * UPDATE. (An upsert would also try to rewrite the row's id, which the database
 * deliberately forbids, and the whole save would be refused.)
 */
export async function completeOnboarding(client: SupabaseClient, userId: string, answers: OnboardingAnswers): Promise<Profile> {
  const row = onboardingRow(answers);
  const { data, error } = await client.from('profiles').update(row).eq('id', userId).select(COLUMNS).maybeSingle();
  if (error) throw error;
  if (data) return data as Profile;

  // Safety net: no profile row yet (should not happen). Create it with a plain insert.
  const inserted = await client.from('profiles').insert({ id: userId, ...row }).select(COLUMNS).single();
  if (inserted.error) throw inserted.error;
  return inserted.data as Profile;
}

/** Her phone's time zone, e.g. "America/Chicago". */
export function deviceTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/New_York';
  } catch {
    return 'America/New_York';
  }
}

/** Turn journal personalization on or off. */
export async function setPersonalization(client: SupabaseClient, userId: string, enabled: boolean): Promise<Profile> {
  const { data, error } = await client
    .from('profiles')
    .update({ personalization_enabled: enabled })
    .eq('id', userId)
    .select(COLUMNS)
    .single();
  if (error) throw error;
  return data as Profile;
}
