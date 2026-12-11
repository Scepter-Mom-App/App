import type { SupabaseClient } from '@supabase/supabase-js';

export type Profile = {
  id: string;
  first_name: string | null;
  heart_categories: string[];
  children_names: string[];
  reminder_time: string; // "07:30:00": the morning reminder
  timezone: string;
  /** Gentle reminders she wants (Barbara, 2026-12-07). Evening is for members. */
  morning_reminder?: boolean;
  evening_reminder?: boolean;
  evening_reminder_time?: string; // "20:30:00"
  personalization_enabled: boolean;
  onboarded_at: string | null;
  /** When she confirmed she is 18 or older. */
  age_confirmed_at?: string | null;
  /** When she agreed to the health data consent, and which version (null: not agreed or withdrawn). */
  health_consent_at?: string | null;
  health_consent_version?: string | null;
};

const COLUMNS =
  'id, first_name, heart_categories, children_names, reminder_time, timezone, personalization_enabled, onboarded_at, age_confirmed_at, health_consent_at, health_consent_version, morning_reminder, evening_reminder, evening_reminder_time';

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
  /** She ticked the health data consent box (this version). */
  health_consent?: string | null;
};

/** The exact fields onboarding writes. Exported so the database test can run the same update. */
export function onboardingRow(answers: OnboardingAnswers, now: Date = new Date()) {
  const { health_consent, ...rest } = answers;
  const consent = health_consent ? { health_consent_at: now.toISOString(), health_consent_version: health_consent } : {};
  return { ...rest, ...consent, onboarded_at: now.toISOString() };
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

async function updateProfile(client: SupabaseClient, userId: string, patch: Partial<Profile>): Promise<Profile> {
  const { data, error } = await client.from('profiles').update(patch).eq('id', userId).select(COLUMNS).single();
  if (error) throw error;
  return data as Profile;
}

/** Her first name, saved as soon as she gives it in the welcome. */
export function saveFirstName(client: SupabaseClient, userId: string, firstName: string): Promise<Profile> {
  return updateProfile(client, userId, { first_name: firstName.trim().slice(0, 60) });
}

/** Most children we keep names for (the database allows 10). */
export const MAX_CHILDREN = 10;

/** Her children's first names (Barbara, 2026-12-11), used only inside her prayers. Blank ones are dropped. */
export function cleanChildrenNames(names: string[]): string[] {
  return names.map((n) => n.trim().replace(/\s+/g, ' ').slice(0, 40)).filter(Boolean).slice(0, MAX_CHILDREN);
}

export function saveChildrenNames(client: SupabaseClient, userId: string, names: string[]): Promise<Profile> {
  return updateProfile(client, userId, { children_names: cleanChildrenNames(names) });
}

/** "I'm 18 or older." */
export function confirmAge(client: SupabaseClient, userId: string): Promise<Profile> {
  return updateProfile(client, userId, { age_confirmed_at: new Date().toISOString() });
}

/** She agreed to the health data consent (this version). */
export function giveHealthConsent(client: SupabaseClient, userId: string, version: string): Promise<Profile> {
  return updateProfile(client, userId, { health_consent_at: new Date().toISOString(), health_consent_version: version });
}

/** She withdrew her consent. Personalization goes off too, since it reads her journal. */
export function withdrawHealthConsent(client: SupabaseClient, userId: string): Promise<Profile> {
  return updateProfile(client, userId, { health_consent_at: null, health_consent_version: null, personalization_enabled: false });
}

/** Has she agreed to the current consent? */
export function hasConsent(profile: Profile | null | undefined): boolean {
  return Boolean(profile?.health_consent_at);
}

/**
 * Deletes her journal and every word she typed that we kept: journal entries, prayer requests,
 * highlighted words, and the notes she added to prayers (answered notes and feedback notes).
 * Prayer sentences are never stored.
 */
export async function deleteTypedContent(client: SupabaseClient, userId: string): Promise<void> {
  for (const table of ['prayer_requests', 'highlighted_words', 'journal_entries', 'wisdom_saved']) {
    const res = await client.from(table).delete().eq('user_id', userId);
    if (res.error) throw res.error;
  }
  const notes = await client.from('prayers').update({ answered_note: null, rating_note: null }).eq('user_id', userId);
  if (notes.error) throw notes.error;
}

/** Her morning reminder time ("HH:MM", her time zone). Also follows the phone's current time zone. */
export function setReminderTime(client: SupabaseClient, userId: string, time: string): Promise<Profile> {
  return updateProfile(client, userId, { reminder_time: time, timezone: deviceTimeZone() });
}
