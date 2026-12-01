import type { SupabaseClient } from '@supabase/supabase-js';
import versesFile from '../data/verses.json';
import fallbacks from '../data/fallback-prayers.json';
import { lookup } from '../../supabase/functions/_shared/scripture.ts';
import { detectCrisis } from '../../supabase/functions/_shared/crisis.ts';

export type Prayer = {
  /** null for a prayer shown offline (not stored, so it can't be saved or rated) */
  id: string | null;
  prayer_date: string;
  categories: string[];
  verse_category: string;
  verse_ref: string;
  verse_text: string;
  prayer: string;
  step: string;
  source: 'ai' | 'fallback';
  celebration: boolean;
  saved: boolean;
  rating: -1 | 1 | null;
  rating_note: string | null;
  /** Highlighted ranges in the prayer text (saved prayers). */
  highlights?: [number, number][];
  answered_at?: string | null;
  answered_note?: string | null;
};

export type PrayerResult = { status: 'ok'; prayer: Prayer } | { status: 'crisis' };

const COLUMNS = 'id, prayer_date, categories, verse_category, verse_ref, prayer, step, source, celebration, saved, rating, rating_note, highlights, answered_at, answered_note';
const verses = versesFile.verses as Record<string, string>;

const withText = (row: Omit<Prayer, 'verse_text'>): Prayer => ({ ...row, verse_text: lookup(row.verse_ref, verses) });

/** Today's prayer if she already has one. */
export async function fetchPrayerFor(client: SupabaseClient, userId: string, date: string): Promise<Prayer | null> {
  const { data, error } = await client.from('prayers').select(COLUMNS).eq('user_id', userId).eq('prayer_date', date).maybeSingle();
  if (error) throw error;
  return data ? withText(data as Omit<Prayer, 'verse_text'>) : null;
}

export async function fetchSavedPrayers(client: SupabaseClient, userId: string): Promise<Prayer[]> {
  const { data, error } = await client
    .from('prayers')
    .select(COLUMNS)
    .eq('user_id', userId)
    .eq('saved', true)
    .order('prayer_date', { ascending: false });
  if (error) throw error;
  return (data ?? []).map((r) => withText(r as Omit<Prayer, 'verse_text'>));
}

export async function fetchAnsweredPrayers(client: SupabaseClient, userId: string): Promise<Prayer[]> {
  const { data, error } = await client
    .from('prayers')
    .select(COLUMNS)
    .eq('user_id', userId)
    .not('answered_at', 'is', null)
    .order('answered_at', { ascending: false });
  if (error) throw error;
  return (data ?? []).map((r) => withText(r as Omit<Prayer, 'verse_text'>));
}

export async function updatePrayer(
  client: SupabaseClient,
  id: string,
  patch: Partial<Pick<Prayer, 'saved' | 'rating' | 'rating_note' | 'highlights' | 'answered_at' | 'answered_note'>>,
): Promise<void> {
  const { error } = await client.from('prayers').update(patch).eq('id', id);
  if (error) throw error;
}

/** A pre-written prayer, used when the server can't be reached. Not stored. */
export function offlinePrayer(categories: string[], date: string, celebration: boolean, random = Math.random): Prayer {
  const cat = categories.length ? categories[Math.floor(random() * categories.length)] : 'something-else';
  const options = fallbacks.filter((f) => f.category === cat);
  const f = (options.length ? options : fallbacks.filter((x) => x.category === 'something-else'))[Math.floor(random() * 5)];
  return withText({
    id: null,
    prayer_date: date,
    categories,
    verse_category: f.category,
    verse_ref: f.ref,
    prayer: f.prayer,
    step: f.step,
    source: 'fallback',
    celebration,
    saved: false,
    rating: null,
    rating_note: null,
  });
}

/** How long to wait for the AI before showing a pre-written prayer instead. */
export const PRAYER_TIMEOUT_MS = 30_000;

/**
 * Asks the server for today's prayer. Her words are checked for crisis signs on her phone first,
 * so nothing is sent if she may be in danger.
 */
export async function requestPrayer(
  client: SupabaseClient,
  args: { categories: string[]; note: string; date: string; celebration: boolean },
  timeoutMs = PRAYER_TIMEOUT_MS,
): Promise<PrayerResult> {
  if (detectCrisis(args.note)) return { status: 'crisis' };

  const call = client.functions.invoke<{ status: 'ok'; prayer: Prayer } | { status: 'crisis' }>('daily-prayer', {
    body: { categories: args.categories, note: args.note.trim() || undefined, date: args.date },
  });
  const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), timeoutMs));
  try {
    const res = await Promise.race([call, timeout]);
    if (res && !res.error && res.data) {
      if (res.data.status === 'crisis') return { status: 'crisis' };
      if (res.data.status === 'ok') return { status: 'ok', prayer: res.data.prayer };
    }
  } catch {
    // fall through to the offline prayer
  }
  return { status: 'ok', prayer: offlinePrayer(args.categories, args.date, args.celebration) };
}
