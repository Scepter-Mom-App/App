import { useEffect, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import library from '../data/verse-library.json';
import versesFile from '../data/verses.json';
import { lookup } from '../../supabase/functions/_shared/scripture.ts';
import { fetchPrayerFor } from './prayer';
import { keptRefs } from './verseRemovals';

/** A steady verse for days without a prayer yet (skipping any Barbara removed). */
export function verseForDay(date: string): string {
  const somethingElse = keptRefs('something-else', library.categories['something-else'].refs);
  const n = date.split('-').reduce((a, b) => a * 31 + Number(b), 7);
  return somethingElse[n % somethingElse.length];
}

export type JournalDay = { verseRef: string; verseText: string; category: string; categories: string[] };

/**
 * Today's verse and category for the journal: from today's prayer if she has one, otherwise a
 * steady verse for the day and the categories she chose last.
 */
export function useJournalDay(client: SupabaseClient | null, userId: string | undefined, date: string, heart: string[] = []): JournalDay | null {
  const [day, setDay] = useState<JournalDay | null>(null);
  useEffect(() => {
    if (!client || !userId) return;
    let cancelled = false;
    const fallback = (): JournalDay => {
      const ref = verseForDay(date);
      return { verseRef: ref, verseText: lookup(ref, versesFile.verses as Record<string, string>), category: heart[0] ?? 'something-else', categories: heart };
    };
    fetchPrayerFor(client, userId, date)
      .then((p) => (p ? { verseRef: p.verse_ref, verseText: p.verse_text, category: p.verse_category, categories: p.categories } : fallback()))
      .catch(fallback)
      .then((d) => !cancelled && setDay(d));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client, userId, date]);
  return day;
}
