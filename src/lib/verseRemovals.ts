import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Library verses Barbara removed in her admin area (Milestone 10). Loaded once after sign-in; until then
 * (or offline) nothing is removed. Used where the app picks a verse by itself: the journal's verse for a day
 * without a prayer, and tonight's rest verse.
 */
let removed = new Set<string>();

export async function loadVerseRemovals(client: SupabaseClient): Promise<void> {
  try {
    const { data, error } = await client.from('verse_removals').select('category, ref');
    if (!error && Array.isArray(data)) removed = new Set(data.map((r: { category: string; ref: string }) => `${r.category}|${r.ref}`));
  } catch {
    // Keep what we had.
  }
}

/** The category's verses without removed ones; never empty. */
export function keptRefs(category: string, refs: readonly string[]): string[] {
  const kept = refs.filter((r) => !removed.has(`${category}|${r}`));
  return kept.length ? kept : [...refs];
}

/** For tests. */
export function setVerseRemovals(list: { category: string; ref: string }[]): void {
  removed = new Set(list.map((r) => `${r.category}|${r.ref}`));
}
