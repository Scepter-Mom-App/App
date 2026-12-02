import type { SupabaseClient } from '@supabase/supabase-js';
import { splitBody, type Entry } from './journal';
import { longDate } from './dates';

const COLUMNS = 'id, entry_date, prompt, verse_ref, body, locked, highlights, answered_at, answered_note, linger_word, sections, created_at';
const PAGE = 1000;

/** Every one of her entries, oldest first (read through her own session, so RLS applies). */
export async function fetchAllEntries(client: SupabaseClient, userId: string): Promise<Entry[]> {
  const all: Entry[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await client
      .from('journal_entries')
      .select(COLUMNS)
      .eq('user_id', userId)
      .order('entry_date', { ascending: true })
      .order('created_at', { ascending: true })
      .range(from, from + PAGE - 1);
    if (error) throw error;
    all.push(...((data ?? []) as Entry[]));
    if (!data || data.length < PAGE) return all;
  }
}

/** A plain-text journal that opens anywhere. */
export function journalAsText(entries: Entry[], exportedOn: Date = new Date()): string {
  const rule = '—'.repeat(24);
  const out: string[] = [
    'My Scepter journal',
    `Exported on ${exportedOn.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}`,
    `${entries.length} ${entries.length === 1 ? 'entry' : 'entries'}`,
    '',
  ];
  for (const e of entries) {
    out.push(rule, longDate(e.entry_date) + (e.locked ? '  (locked)' : ''));
    if (e.verse_ref) out.push(`Verse: ${e.verse_ref} (World English Bible)`);
    if (e.prompt) out.push(`Prompt: ${e.prompt}`);
    if (e.linger_word) out.push(`Your word: ${e.linger_word}`);
    const parts = splitBody(e);
    if (parts) for (const part of parts) out.push('', part.prompt, part.text);
    else out.push('', e.body.trim() || '(empty)');
    out.push('');
    if (e.answered_at) {
      const when = new Date(e.answered_at).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
      out.push(`Answered on ${when}${e.answered_note ? `: ${e.answered_note}` : ''}`, '');
    }
  }
  return out.join('\n');
}

/** Builds the file on her phone and opens the share sheet (or downloads it). Nothing is uploaded. */
export async function exportJournal(client: SupabaseClient, userId: string): Promise<'shared' | 'downloaded' | 'cancelled' | 'empty'> {
  const entries = await fetchAllEntries(client, userId);
  if (entries.length === 0) return 'empty';
  const name = `Scepter journal ${new Date().toISOString().slice(0, 10)}.txt`;
  const file = new File([journalAsText(entries)], name, { type: 'text/plain' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'My Scepter journal' });
      return 'shared';
    } catch {
      return 'cancelled';
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return 'downloaded';
}
