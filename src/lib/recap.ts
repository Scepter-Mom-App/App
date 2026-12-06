import type { SupabaseClient } from '@supabase/supabase-js';
import {
  addDays,
  firstSentence,
  recapWeekFor,
  weekWord,
  type RecapAi,
  type RecapOwn,
} from '../../supabase/functions/_shared/recap.ts';
import { localDate } from './dates';
import { splitBody, type Entry, type PrayerRequest, type Word } from './journal';

export type StoredRecap = RecapAi & { seen_pages: string[] };

const RECAP_COLUMNS = 'week_start, word, blessing, themes_title, themes_body, win_title, win_body, verse_ref, verse_category, source, seen_pages';

/** Her stored look-backs, newest first (read through RLS; former members can still read theirs). */
export async function listRecaps(client: SupabaseClient, userId: string): Promise<StoredRecap[]> {
  const { data, error } = await client.from('weekly_recaps').select(RECAP_COLUMNS).eq('user_id', userId).order('week_start', { ascending: false });
  if (error) throw error;
  return (data ?? []) as StoredRecap[];
}

export async function fetchStoredRecap(client: SupabaseClient, userId: string, weekStart: string): Promise<StoredRecap | null> {
  const { data, error } = await client.from('weekly_recaps').select(RECAP_COLUMNS).eq('user_id', userId).eq('week_start', weekStart).maybeSingle();
  if (error) throw error;
  return (data as StoredRecap | null) ?? null;
}

export type RecapResult = { status: 'ok'; recap: StoredRecap } | { status: 'quiet' | 'membership' | 'error' };

/** Her stored week, or asks the weekly-recap function to write it (members only). */
export async function loadRecap(client: SupabaseClient, userId: string, weekStart: string): Promise<RecapResult> {
  try {
    const stored = await fetchStoredRecap(client, userId, weekStart);
    if (stored) return { status: 'ok', recap: stored };
  } catch {
    /* ask the function */
  }
  try {
    const res = await client.functions.invoke<{ recap: StoredRecap | null; reason?: string }>('weekly-recap', { body: { week_start: weekStart } });
    if (res.error || !res.data) return { status: 'error' };
    if (res.data.recap) return { status: 'ok', recap: { ...res.data.recap, seen_pages: res.data.recap.seen_pages ?? [] } };
    return { status: res.data.reason === 'membership' ? 'membership' : 'quiet' };
  } catch {
    return { status: 'error' };
  }
}

export async function markSeen(client: SupabaseClient, userId: string, weekStart: string, seen: string[]): Promise<void> {
  const { error } = await client.from('weekly_recaps').update({ seen_pages: seen }).eq('user_id', userId).eq('week_start', weekStart);
  if (error) throw error;
}

/** The local date of a timestamp, on her phone. */
const dayOf = (iso: string) => localDate(new Date(iso));
const inWeek = (day: string, start: string) => day >= start && day <= addDays(start, 6);
const clip = (s: string, n = 90) => {
  const t = s.replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1).replace(/\s+\S*$/, '')}…` : t;
};

type WeekPrayerRow = { prayer_date: string; prayer: string; saved: boolean; answered_at: string | null; answered_note: string | null; safety_level: number | null };

export type OwnWeek = RecapOwn & { level2: boolean };

/**
 * The pages built from her own rows for that week, on her phone. Locked entries (and requests and
 * words from locked entries) are never used.
 */
export function ownWeek(
  weekStart: string,
  rows: { entries: Entry[]; prayers: WeekPrayerRow[]; requests: PrayerRequest[]; words: Word[] },
): OwnWeek {
  const lockedIds = new Set(rows.entries.filter((e) => e.locked).map((e) => e.id));
  const entries = rows.entries.filter((e) => !e.locked);
  const weekEntries = entries.filter((e) => inWeek(e.entry_date, weekStart));
  const weekPrayers = rows.prayers.filter((p) => inWeek(p.prayer_date, weekStart));
  const requests = rows.requests.filter((r) => !r.entry_id || !lockedIds.has(r.entry_id));

  const words = rows.words.filter((w) => inWeek(dayOf(w.created_at), weekStart) && (!w.entry_id || !lockedIds.has(w.entry_id)));
  const saved = weekPrayers.find((p) => p.saved);

  const answered: string[] = [];
  const add = (s: string | null | undefined) => {
    const t = s ? clip(s) : '';
    if (t && !answered.includes(t)) answered.push(t);
  };
  for (const r of requests) if (r.answered_at && inWeek(dayOf(r.answered_at), weekStart)) add(r.answered_note || r.body);
  for (const e of entries) if (e.answered_at && inWeek(dayOf(e.answered_at), weekStart)) add(e.answered_note || 'A prayer from your journal, answered.');
  for (const p of rows.prayers) if (p.answered_at && inWeek(dayOf(p.answered_at), weekStart)) add(p.answered_note || 'A morning prayer, answered.');
  for (const e of weekEntries) {
    if (e.kind !== 'thank') continue;
    const part = splitBody(e)?.find((s) => s.key === 'thank');
    if (part) add(firstSentence(part.text, 90));
  }

  return {
    highlightedWord: weekWord(words),
    savedPrayer: saved ? firstSentence(saved.prayer) : null,
    openRequests: requests.filter((r) => !r.answered_at).map((r) => clip(r.body, 80)),
    answered,
    // Any entry (locked or not) or prayer that week with a Level 2 safety result.
    level2: rows.entries.some((e) => inWeek(e.entry_date, weekStart) && e.safety_level === 2) || weekPrayers.some((p) => p.safety_level === 2),
  };
}

export async function fetchOwnWeek(client: SupabaseClient, userId: string, weekStart: string): Promise<OwnWeek> {
  const [entries, prayers, requests, words] = await Promise.all([
    client
      .from('journal_entries')
      .select('id, entry_date, prompt, verse_ref, body, locked, highlights, answered_at, answered_note, safety_level, mode, kind, linger_word, categories, sections, created_at')
      .eq('user_id', userId)
      .order('entry_date', { ascending: false })
      .then((r) => (r.data ?? []) as Entry[]),
    client
      .from('prayers')
      .select('prayer_date, prayer, saved, answered_at, answered_note, safety_level')
      .eq('user_id', userId)
      .order('prayer_date', { ascending: false })
      .then((r) => (r.data ?? []) as WeekPrayerRow[]),
    client
      .from('prayer_requests')
      .select('id, body, entry_id, answered_at, answered_note, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .then((r) => (r.data ?? []) as PrayerRequest[]),
    client
      .from('highlighted_words')
      .select('id, word, verse_ref, entry_id, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .then((r) => (r.data ?? []) as Word[]),
  ]);
  return ownWeek(weekStart, { entries, prayers, requests, words });
}

/**
 * The week to offer on the card today (Sunday to Tuesday), if she prayed or wrote that week
 * (unlocked entries) or it's already written. Null otherwise.
 */
export async function weekToOffer(client: SupabaseClient, userId: string, today = localDate()): Promise<string | null> {
  const week = recapWeekFor(today);
  if (!week) return null;
  const end = addDays(week, 6);
  const [stored, prayed, wrote] = await Promise.all([
    fetchStoredRecap(client, userId, week).catch(() => null),
    client
      .from('prayers')
      .select('id')
      .eq('user_id', userId)
      .gte('prayer_date', week)
      .lte('prayer_date', end)
      .limit(1)
      .then((r) => (r.data ?? []).length > 0),
    client
      .from('journal_entries')
      .select('id')
      .eq('user_id', userId)
      .eq('locked', false)
      .gte('entry_date', week)
      .lte('entry_date', end)
      .limit(1)
      .then((r) => (r.data ?? []).length > 0),
  ]);
  return stored || prayed || wrote ? week : null;
}
