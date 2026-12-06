import type { SupabaseClient } from '@supabase/supabase-js';
import versesFile from '../data/verses.json';
import { lookup } from '../../supabase/functions/_shared/scripture.ts';
import { fallbackLevel } from '../../supabase/functions/_shared/safety.ts';
import type { WisdomAnswer, WisdomDraft } from '../../supabase/functions/_shared/wisdom.ts';
import type { Level } from './safety';

export type { WisdomAnswer };
export { QUESTION_MAX, QUESTION_MIN } from '../../supabase/functions/_shared/wisdom.ts';

const verses = versesFile.verses as Record<string, string>;

export type WisdomResult =
  | { status: 'ok'; answer: WisdomAnswer; level: Level }
  | { status: 'crisis' }
  | { status: 'paywall'; level: Level }
  | { status: 'limit'; level: Level }
  | { status: 'consent' }
  | { status: 'error' };

/** Verse text for a reference, from the WEB file on her phone. */
export function withVerses(d: WisdomDraft, source: 'ai' | 'fallback' = 'ai'): WisdomAnswer {
  return {
    verses: d.verse_refs.map((ref) => ({ ref, text: lookup(ref, verses) })),
    weigh: d.weigh,
    prayer: d.prayer,
    helpNote: d.help_note || null,
    source,
  };
}

/**
 * Asks for wisdom. The server checks her words for safety first (status "crisis" = Level 2). If the
 * server can't be reached, clear danger phrases are still checked here on her phone.
 */
export async function askWisdom(client: SupabaseClient, question: string): Promise<WisdomResult> {
  try {
    const { data, error } = await client.functions.invoke<WisdomResult>('wisdom', { body: { question } });
    if (!error && data && ['ok', 'crisis', 'paywall', 'limit'].includes(data.status)) return data;
    const status = (error as { context?: Response } | null)?.context?.status;
    if (status === 403) return { status: 'consent' };
  } catch {
    /* below */
  }
  if (fallbackLevel(question) === 2) return { status: 'crisis' };
  return { status: 'error' };
}

export type SavedWisdom = { id: string; question: string; created_at: string; answer: WisdomAnswer };

export async function saveWisdom(client: SupabaseClient, userId: string, question: string, a: WisdomAnswer): Promise<void> {
  const { error } = await client.from('wisdom_saved').insert({
    user_id: userId,
    question,
    verse_refs: a.verses.map((v) => v.ref),
    weigh: a.weigh,
    prayer: a.prayer,
    help_note: a.helpNote,
  });
  if (error) throw error;
}

export async function listSavedWisdom(client: SupabaseClient, userId: string): Promise<SavedWisdom[]> {
  const { data, error } = await client
    .from('wisdom_saved')
    .select('id, question, verse_refs, weigh, prayer, help_note, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return ((data ?? []) as { id: string; question: string; verse_refs: string[]; weigh: string[]; prayer: string; help_note: string | null; created_at: string }[]).map(
    (r) => ({
      id: r.id,
      question: r.question,
      created_at: r.created_at,
      answer: withVerses({ verse_refs: r.verse_refs, weigh: r.weigh, prayer: r.prayer, help_note: r.help_note ?? '' }),
    }),
  );
}

export async function deleteSavedWisdom(client: SupabaseClient, id: string): Promise<void> {
  const { error } = await client.from('wisdom_saved').delete().eq('id', id);
  if (error) throw error;
}
