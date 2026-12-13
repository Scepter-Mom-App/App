import type { SupabaseClient } from '@supabase/supabase-js';
import versesFile from '../data/verses.json';
import fallbacks from '../data/fallback-prayers.json';
import { lookup } from '../../supabase/functions/_shared/scripture.ts';
import { fallbackLevel } from '../../supabase/functions/_shared/safety.ts';
import { chooseFallback, type Library } from '../../supabase/functions/_shared/picker.ts';
import library from '../data/verse-library.json';
import { keptRefs } from './verseRemovals';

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
  /** Safety level of the sentence she typed: 1 shows the quiet support line (once a week). */
  safety_level?: 0 | 1 | null;
  /** Only on a prepared prayer shown because the service couldn't be reached: a short reason. */
  offlineReason?: string;
};

export type PrayerResult = { status: 'ok'; prayer: Prayer } | { status: 'crisis' } | { status: 'paywall' } | { status: 'unavailable' };

const COLUMNS = 'id, prayer_date, categories, verse_category, verse_ref, prayer, step, source, celebration, saved, rating, rating_note, highlights, answered_at, answered_note, safety_level';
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

/** The verse library as this phone sees it: approved verses only, none removed (Barbara's review). */
export function approvedLibrary(): Library {
  const categories: Library['categories'] = {};
  for (const [id, c] of Object.entries((library as Library).categories)) {
    const refs = keptRefs(id, c.refs);
    if (refs.length) categories[id] = { ...c, refs };
  }
  return { categories };
}

/** A pre-written prayer, used when the server can't be reached. Not stored. Null if none has an approved verse. */
export function offlinePrayer(categories: string[], date: string, celebration: boolean, random = Math.random, reason?: string): Prayer | null {
  const lib = approvedLibrary();
  const cats = categories.filter((c) => lib.categories[c]);
  const prefer = cats.length ? cats[Math.floor(random() * cats.length)] : 'something-else';
  const f = chooseFallback(fallbacks, lib, prefer, categories, random);
  if (!f) return null;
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
    offlineReason: reason,
  });
}

/** How long to wait for the prayer service before checking whether the prayer was saved anyway. */
export const PRAYER_TIMEOUT_MS = 60_000;
const RECHECKS = 12; // about 45 s: the service may still finish after the browser drops the request
const RECHECK_EVERY_MS = 4_000;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Short, non-personal description of why the service call failed. */
async function describe(error: unknown): Promise<string> {
  const e = error as { name?: string; message?: string; context?: Response | { message?: string } };
  if (e?.context && 'status' in e.context && typeof e.context.status === 'number') {
    let detail = '';
    try {
      detail = JSON.stringify(await e.context.clone().json()).slice(0, 80);
    } catch {
      /* not JSON */
    }
    return `service ${e.context.status} ${detail}`.trim();
  }
  // A fetch that never got an answer (offline, blocked, or the service crashed before replying).
  const inner = e?.context && 'message' in e.context ? e.context.message : '';
  if (inner) return `${e?.name ?? 'Error'}: ${inner}`.slice(0, 80);
  return (e?.name || e?.message || 'unknown').slice(0, 80);
}

/**
 * Asks the server for today's prayer. The server runs the safety-only check on her sentence first
 * (status "crisis" = Level 2: show the support screen). If the service is slow or unreachable, the
 * app checks whether today's prayer was saved anyway before showing a prepared prayer; her sentence
 * is then checked for clear danger phrases on her phone.
 */
export async function requestPrayer(
  client: SupabaseClient,
  args: { userId: string; categories: string[]; note: string; date: string; celebration: boolean },
  opts: { timeoutMs?: number; recheckEveryMs?: number } = {},
): Promise<PrayerResult> {
  let reason = 'timed out';
  try {
    const call = client.functions.invoke<PrayerResult>('daily-prayer', {
      body: { categories: args.categories, note: args.note.trim() || undefined, date: args.date },
    });
    const res = await Promise.race([call, sleep(opts.timeoutMs ?? PRAYER_TIMEOUT_MS).then(() => null)]);
    if (res && !res.error && res.data) {
      if (res.data.status === 'crisis') return { status: 'crisis' };
      if (res.data.status === 'paywall') return { status: 'paywall' };
      if (res.data.status === 'unavailable') return { status: 'unavailable' };
      if (res.data.status === 'ok') return { status: 'ok', prayer: res.data.prayer };
    }
    if (res?.error) reason = await describe(res.error);
  } catch (e) {
    reason = await describe(e);
  }

  // Couldn't reach the safety check on the server: clear danger phrases decide on her phone.
  if (fallbackLevel(args.note) === 2) return { status: 'crisis' };

  // The service may still have finished and saved today's prayer: look for it before falling back.
  for (let i = 0; i < RECHECKS; i++) {
    try {
      const saved = await fetchPrayerFor(client, args.userId, args.date);
      if (saved) return { status: 'ok', prayer: saved };
    } catch {
      /* keep trying briefly */
    }
    if (i < RECHECKS - 1) await sleep(opts.recheckEveryMs ?? RECHECK_EVERY_MS);
  }
  const offline = offlinePrayer(args.categories, args.date, args.celebration, Math.random, reason);
  return offline ? { status: 'ok', prayer: offline } : { status: 'unavailable' };
}
