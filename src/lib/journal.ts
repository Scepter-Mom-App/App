import type { SupabaseClient } from '@supabase/supabase-js';
import type { Range } from './highlights';

export type Entry = {
  id: string;
  entry_date: string;
  prompt: string | null;
  verse_ref: string | null;
  body: string;
  locked: boolean;
  highlights: Range[];
  answered_at: string | null;
  answered_note: string | null;
  /** Safety-only check result (0, 1, 2). Only decides whether to offer help. */
  safety_level?: 0 | 1 | 2 | null;
};

const COLUMNS = 'id, entry_date, prompt, verse_ref, body, locked, highlights, answered_at, answered_note, safety_level';

export async function fetchEntry(client: SupabaseClient, userId: string, date: string): Promise<Entry | null> {
  const { data, error } = await client.from('journal_entries').select(COLUMNS).eq('user_id', userId).eq('entry_date', date).maybeSingle();
  if (error) throw error;
  return data as Entry | null;
}

export async function listEntries(client: SupabaseClient, userId: string): Promise<Entry[]> {
  const { data, error } = await client.from('journal_entries').select(COLUMNS).eq('user_id', userId).order('entry_date', { ascending: false }).limit(60);
  if (error) throw error;
  return (data ?? []) as Entry[];
}

export async function listAnswered(client: SupabaseClient, userId: string): Promise<Entry[]> {
  const { data, error } = await client
    .from('journal_entries')
    .select(COLUMNS)
    .eq('user_id', userId)
    .not('answered_at', 'is', null)
    .order('answered_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as Entry[];
}

/** Creates the day's entry (plain insert; one per day). */
export async function createEntry(
  client: SupabaseClient,
  userId: string,
  e: Pick<Entry, 'entry_date' | 'prompt' | 'verse_ref' | 'body' | 'locked'>,
): Promise<Entry> {
  const { data, error } = await client.from('journal_entries').insert({ user_id: userId, ...e }).select(COLUMNS).single();
  if (error) throw error;
  return data as Entry;
}

export async function updateEntry(
  client: SupabaseClient,
  id: string,
  patch: Partial<Pick<Entry, 'body' | 'locked' | 'highlights' | 'answered_at' | 'answered_note' | 'safety_level'>>,
): Promise<Entry> {
  const { data, error } = await client.from('journal_entries').update(patch).eq('id', id).select(COLUMNS).single();
  if (error) throw error;
  return data as Entry;
}

export async function deleteEntry(client: SupabaseClient, id: string): Promise<void> {
  const { error } = await client.from('journal_entries').delete().eq('id', id);
  if (error) throw error;
}
