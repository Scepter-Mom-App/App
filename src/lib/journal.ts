import type { SupabaseClient } from '@supabase/supabase-js';
import type { Range } from './highlights';
import type { EntryPrompts } from '../data/journalPrompts';
import { libraryPrompts } from '../data/journalPrompts';

export type MovementKey = 'come' | 'linger' | 'ask' | 'thank' | 'rise';
/** Which part of `body` answers which prompt: lengths in order, parts joined by a blank line. */
export type Section = { key: MovementKey; prompt: string; length: number };
export type EntryMode = 'today' | 'story' | 'free';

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
  mode?: EntryMode;
  kind?: 'ask' | 'thank' | null;
  linger_word?: string | null;
  categories?: string[];
  sections?: Section[] | null;
  created_at?: string;
};

const COLUMNS =
  'id, entry_date, prompt, verse_ref, body, locked, highlights, answered_at, answered_note, safety_level, mode, kind, linger_word, categories, sections, created_at';

const SEP = '\n\n';

/** Her answers, in order, as one text (skipped movements are left out). */
export function composeBody(parts: { key: MovementKey; prompt: string; text: string }[]): { body: string; sections: Section[] } {
  const kept = parts.map((p) => ({ ...p, text: p.text.trim() })).filter((p) => p.text);
  return {
    body: kept.map((p) => p.text).join(SEP),
    sections: kept.map((p) => ({ key: p.key, prompt: p.prompt, length: p.text.length })),
  };
}

/** The parts of an entry, with where each starts in `body`. Null if the entry is free writing. */
export function splitBody(entry: Pick<Entry, 'body' | 'sections'>): { key: MovementKey; prompt: string; start: number; text: string }[] | null {
  if (!entry.sections?.length) return null;
  const out: { key: MovementKey; prompt: string; start: number; text: string }[] = [];
  let at = 0;
  for (const s of entry.sections) {
    out.push({ key: s.key, prompt: s.prompt, start: at, text: entry.body.slice(at, at + s.length) });
    at += s.length + SEP.length;
  }
  // If the stored lengths no longer match the text, show it as free writing instead.
  return at - SEP.length === entry.body.length ? out : null;
}

export async function fetchEntry(client: SupabaseClient, id: string): Promise<Entry | null> {
  const { data, error } = await client.from('journal_entries').select(COLUMNS).eq('id', id).maybeSingle();
  if (error) throw error;
  return data as Entry | null;
}

export async function listEntries(client: SupabaseClient, userId: string): Promise<Entry[]> {
  const { data, error } = await client.from('journal_entries').select(COLUMNS).eq('user_id', userId).order('created_at', { ascending: false }).limit(60);
  if (error) throw error;
  return (data ?? []) as Entry[];
}

/** Every entry she has (locked ones too: her own search includes them). Read in pages through RLS. */
export async function listAllEntries(client: SupabaseClient, userId: string): Promise<Entry[]> {
  const page = 500;
  const all: Entry[] = [];
  for (let from = 0; ; from += page) {
    const { data, error } = await client
      .from('journal_entries')
      .select(COLUMNS)
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .range(from, from + page - 1);
    if (error) throw error;
    all.push(...((data ?? []) as Entry[]));
    if (!data || data.length < page) return all;
  }
}

/** Lower case, no accents, straight quotes: so "Lord’s" finds "lord's". */
export function searchFold(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .toLowerCase();
}

export type SearchHit = { entry: Entry; snippet: string };

/**
 * Her journal search, done on this phone only: the words she types are never sent anywhere, logged or
 * analysed (SAFETY AND LEGAL). Every word must appear somewhere in the entry. The snippet shows the first match.
 */
export function searchEntries(entries: Entry[], query: string): SearchHit[] {
  const words = searchFold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const hits: SearchHit[] = [];
  for (const entry of entries) {
    const text = [entry.body, entry.linger_word ?? '', entry.prompt ?? '', entry.answered_note ?? '', entry.verse_ref ?? ''].join('\n');
    const folded = searchFold(text);
    if (!words.every((w) => folded.includes(w))) continue;
    // Folding keeps the length for ordinary text, so the position matches the original; if not, start at 0.
    const at = folded.length === text.length ? folded.indexOf(words[0]) : 0;
    const start = Math.max(0, at - 40);
    const raw = text.slice(start, start + 120).replace(/\s+/g, ' ').trim();
    hits.push({ entry, snippet: `${start > 0 ? '…' : ''}${raw}${start + 120 < text.length ? '…' : ''}` });
  }
  return hits;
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

export type NewEntry = Pick<Entry, 'entry_date' | 'prompt' | 'verse_ref' | 'body' | 'locked'> &
  Partial<Pick<Entry, 'mode' | 'kind' | 'linger_word' | 'categories' | 'sections' | 'answered_at'>>;

/** Adds an entry (she may write more than one a day). */
export async function createEntry(client: SupabaseClient, userId: string, e: NewEntry): Promise<Entry> {
  const { data, error } = await client.from('journal_entries').insert({ user_id: userId, ...e }).select(COLUMNS).single();
  if (error) throw error;
  return data as Entry;
}

export async function updateEntry(
  client: SupabaseClient,
  id: string,
  patch: Partial<Pick<Entry, 'body' | 'locked' | 'highlights' | 'answered_at' | 'answered_note' | 'safety_level' | 'sections'>>,
): Promise<Entry> {
  const { data, error } = await client.from('journal_entries').update(patch).eq('id', id).select(COLUMNS).single();
  if (error) throw error;
  return data as Entry;
}

export async function deleteEntry(client: SupabaseClient, id: string): Promise<void> {
  const { error } = await client.from('journal_entries').delete().eq('id', id);
  if (error) throw error;
}

/* ---- Her highlighted words (Linger) ---- */

export type Word = { id: string; word: string; verse_ref: string; entry_id: string | null; created_at: string };

export async function saveWord(client: SupabaseClient, userId: string, w: { word: string; verse_ref: string; entry_id: string }): Promise<void> {
  const { error } = await client.from('highlighted_words').insert({ user_id: userId, ...w });
  if (error) throw error;
}

export async function listWords(client: SupabaseClient, userId: string): Promise<Word[]> {
  const { data, error } = await client.from('highlighted_words').select('id, word, verse_ref, entry_id, created_at').eq('user_id', userId).order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as Word[];
}

/* ---- Her prayer requests (Ask) ---- */

export type PrayerRequest = { id: string; body: string; entry_id: string | null; answered_at: string | null; answered_note: string | null; created_at: string };

const REQUEST_COLUMNS = 'id, body, entry_id, answered_at, answered_note, created_at';

export async function addPrayerRequest(client: SupabaseClient, userId: string, r: { body: string; entry_id: string }): Promise<void> {
  const { error } = await client.from('prayer_requests').insert({ user_id: userId, ...r });
  if (error) throw error;
}

export async function listPrayerRequests(client: SupabaseClient, userId: string): Promise<PrayerRequest[]> {
  const { data, error } = await client.from('prayer_requests').select(REQUEST_COLUMNS).eq('user_id', userId).order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as PrayerRequest[];
}

export async function updatePrayerRequest(client: SupabaseClient, id: string, patch: Partial<Pick<PrayerRequest, 'answered_at' | 'answered_note'>>): Promise<void> {
  const { error } = await client.from('prayer_requests').update(patch).eq('id', id);
  if (error) throw error;
}

export async function deletePrayerRequest(client: SupabaseClient, id: string): Promise<void> {
  const { error } = await client.from('prayer_requests').delete().eq('id', id);
  if (error) throw error;
}

/* ---- Today's prompts ---- */

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const PROMPTS_KEY = 'scepter.journalPrompts';

/**
 * The four prompts for a new entry. TODAY: her category's library prompts, varied by the AI once a
 * day. MY STORY: shaped by broad themes (personalization on only). Falls back to the library, as
 * written, if the service is slow or unavailable. Kept on her phone for the day.
 */
export async function fetchJournalPrompts(
  client: SupabaseClient,
  args: { mode: 'today' | 'story'; category: string; date: string },
  timeoutMs = 12_000,
): Promise<EntryPrompts & { source: 'ai' | 'library' }> {
  const key = `${args.date}|${args.mode}|${args.category}`;
  try {
    const cached = JSON.parse(localStorage.getItem(PROMPTS_KEY) ?? 'null') as { key: string; value: EntryPrompts & { source: 'ai' | 'library' } } | null;
    if (cached?.key === key) return cached.value;
  } catch {
    /* no cache */
  }
  const library = { ...libraryPrompts(args.mode === 'story' ? 'something-else' : args.category), source: 'library' as const };
  try {
    const res = await Promise.race([
      client.functions.invoke<{ prompts: EntryPrompts; source: 'ai' | 'library' }>('journal-prompts', { body: args }),
      sleep(timeoutMs).then(() => null),
    ]);
    const p = res && !res.error ? res.data?.prompts : null;
    if (p && typeof p.linger === 'string' && typeof p.third === 'string' && typeof p.rise === 'string' && (p.kind === 'ask' || p.kind === 'thank')) {
      const value = { ...p, source: res!.data!.source };
      try {
        localStorage.setItem(PROMPTS_KEY, JSON.stringify({ key, value }));
      } catch {
        /* fine */
      }
      return value;
    }
  } catch {
    /* use the library */
  }
  return library;
}
