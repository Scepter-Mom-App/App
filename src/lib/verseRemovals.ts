import { useSyncExternalStore } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import library from '../data/verse-library.json';
import notesFile from '../data/verse-notes.json';

/**
 * Barbara's verse review, as every mom's app sees it.
 * - Removed (Milestone 10): a verse she took out of one topic.
 * - Approved (Barbara, 2026-12-13): "Unreviewed verses must never be shown to users. Only verses I've approved
 *   go into rotation." Each passage is approved once, with its "About this verse" line.
 * Loaded after sign-in and kept on this phone (so it works offline). Until the first load, nothing is approved.
 */
const CACHE = 'scepter.verseReview';
const NOTES: Record<string, string> = notesFile.notes;
const REFS: Record<string, string[]> = Object.fromEntries(Object.entries(library.categories).map(([id, c]) => [id, c.refs]));

type Review = { removed: { category: string; ref: string }[]; approved: { ref: string; note: string }[] };

let removed = new Set<string>();
let approved = new Map<string, string>();
let version = 0;
const listeners = new Set<() => void>();

function apply(r: Review) {
  removed = new Set(r.removed.map((x) => `${x.category}|${x.ref}`));
  approved = new Map(r.approved.map((x) => [x.ref, x.note]));
  version++;
  listeners.forEach((l) => l());
}

try {
  const saved = localStorage.getItem(CACHE);
  if (saved) apply(JSON.parse(saved) as Review);
} catch {
  // Nothing saved on this phone yet.
}

export async function loadVerseRemovals(client: SupabaseClient): Promise<void> {
  try {
    const [rem, app] = await Promise.all([
      client.from('verse_removals').select('category, ref'),
      client.from('verse_approvals').select('ref, note'),
    ]);
    if (rem.error || app.error || !Array.isArray(rem.data) || !Array.isArray(app.data)) return; // Keep what we had.
    const review: Review = { removed: rem.data, approved: app.data };
    apply(review);
    try {
      localStorage.setItem(CACHE, JSON.stringify(review));
    } catch {
      // Private mode: fine, it loads again next time.
    }
  } catch {
    // Offline: keep what we had.
  }
}

/** The topic's approved verses that she has not removed from it. Can be empty. */
export function keptRefs(category: string, refs: readonly string[] = REFS[category] ?? []): string[] {
  return refs.filter((r) => approved.has(r) && !removed.has(`${category}|${r}`));
}

/** Topics that have at least one approved verse (shown in "What's on your heart today?"). */
export function topicHasVerses(category: string): boolean {
  return keptRefs(category).length > 0;
}

export function isApproved(ref: string): boolean {
  return approved.has(ref);
}

/** The "About this verse" line, only if Barbara approved this exact line. */
export function aboutLine(ref: string): string | null {
  const line = NOTES[ref];
  return line && approved.get(ref) === line ? line : null;
}

/** Re-renders a screen when the review loads or changes. */
export function useVerseReview(): number {
  return useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => version,
  );
}

/** For tests (and Barbara's admin page after she approves). */
export function setVerseRemovals(list: { category: string; ref: string }[]): void {
  apply({ removed: list, approved: [...approved].map(([ref, note]) => ({ ref, note })) });
}
export function setVerseApprovals(list: { ref: string; note?: string }[]): void {
  apply({ removed: [...removed].map((k) => ({ category: k.split('|')[0], ref: k.split('|')[1] })), approved: list.map((x) => ({ ref: x.ref, note: x.note ?? NOTES[x.ref] ?? '' })) });
}
/** Every verse approved with its current line (tests). */
export function approveAllVerses(): void {
  setVerseApprovals(Object.keys(NOTES).map((ref) => ({ ref })));
}
