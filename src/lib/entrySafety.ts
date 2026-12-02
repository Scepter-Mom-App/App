import type { SupabaseClient } from '@supabase/supabase-js';
import { checkText, type Level } from './safety';
import { updateEntry, type Entry } from './journal';

/**
 * The safety-only check on a saved entry (SAFETY AND LEGAL 1): every entry, locked or not,
 * personalization on or off. Runs only when the text is new or changed. Only the level is stored.
 * Returns the level, and whether the support screen should show (Level 2, not already shown for
 * this entry).
 */
export async function checkEntry(
  client: SupabaseClient,
  saved: Entry,
  before: Pick<Entry, 'body' | 'safety_level'> | null,
): Promise<{ entry: Entry; level: Level | null; showSupport: boolean }> {
  if (before && before.body === saved.body && before.safety_level != null) return { entry: saved, level: null, showSupport: false };
  const level = await checkText(client, saved.body);
  let entry = saved;
  try {
    entry = await updateEntry(client, saved.id, { safety_level: level });
  } catch {
    /* the level just isn't remembered; the entry itself is saved */
  }
  return { entry, level, showSupport: level === 2 && before?.safety_level !== 2 };
}
