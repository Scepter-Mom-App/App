/**
 * Chooses today's verse.
 * Rule from the spec: never repeat a verse for the same user until every verse in that
 * category has been used. Her history is per verse, across all categories (Barbara, 2026-12-13): a
 * passage tagged in two topics counts as used in both. We pick among the least-used verses of the topic.
 * Only verses Barbara approved are in the library the functions use (`servedLibrary`).
 */
export type LibraryCategory = { label: string; group: string; reviewed: boolean; refs: string[] };
export type Library = { categories: Record<string, LibraryCategory> };
export type Used = { verse_category: string; verse_ref: string };

export type Pick = { category: string; ref: string; celebration: boolean };

/**
 * Categories she chose that exist in the library (with at least one verse); otherwise "something-else", or any
 * topic with verses. Empty only if no verse is approved yet.
 */
export function usableCategories(selected: string[], library: Library): string[] {
  const has = (c: string) => (library.categories[c]?.refs.length ?? 0) > 0;
  const valid = [...new Set(selected)].filter(has);
  if (valid.length) return valid;
  if (has('something-else')) return ['something-else'];
  const any = Object.keys(library.categories).find(has);
  return any ? [any] : [];
}

export function isCelebration(selected: string[], library: Library): boolean {
  return usableCategories(selected, library).some((c) => library.categories[c].group === 'celebrating');
}

export function pickVerse(selected: string[], library: Library, history: Used[], random: () => number = Math.random): Pick {
  const cats = usableCategories(selected, library);
  const category = cats[Math.floor(random() * cats.length)];
  const refs = library.categories[category].refs;

  const counts = new Map(refs.map((r) => [r, 0]));
  for (const h of history) {
    if (counts.has(h.verse_ref)) counts.set(h.verse_ref, counts.get(h.verse_ref)! + 1);
  }
  const least = Math.min(...counts.values());
  const candidates = refs.filter((r) => counts.get(r) === least);
  const ref = candidates[Math.floor(random() * candidates.length)];
  return { category, ref, celebration: isCelebration(selected, library) };
}

export type Removal = { category: string; ref: string };

/**
 * The library without the verses Barbara removed in her admin area (Milestone 10). A category never ends up
 * empty: if every verse in it were removed, it keeps its full list rather than break.
 */
export function withoutRemoved<L extends Library>(library: L, removed: Removal[]): L {
  if (!removed.length) return library;
  const gone = new Set(removed.map((r) => `${r.category}|${r.ref}`));
  const categories: Record<string, LibraryCategory> = {};
  for (const [id, c] of Object.entries(library.categories)) {
    const refs = c.refs.filter((r) => !gone.has(`${id}|${r}`));
    categories[id] = refs.length ? { ...c, refs } : c;
  }
  return { ...library, categories } as L;
}

/** Reads the removed verses with the server's client. On any error, nothing is removed (never blocks a prayer). */
export async function removedVerses(admin: {
  from(table: string): any; // eslint-disable-line @typescript-eslint/no-explicit-any
}): Promise<Removal[]> {
  try {
    const { data, error } = await admin.from('verse_removals').select('category, ref');
    return error || !Array.isArray(data) ? [] : (data as Removal[]);
  } catch {
    return [];
  }
}

/**
 * Only the verses Barbara approved (Barbara, 2026-12-13: "Unreviewed verses must never be shown to users").
 * A topic with no approved verse is left out.
 */
export function onlyApproved<L extends Library>(library: L, approved: ReadonlySet<string>): L {
  const categories: Record<string, LibraryCategory> = {};
  for (const [id, c] of Object.entries(library.categories)) {
    const refs = c.refs.filter((r) => approved.has(r));
    if (refs.length) categories[id] = { ...c, refs };
  }
  return { ...library, categories } as L;
}

/** Reads the approved passages. On any error, nothing is approved (an unreviewed verse is never shown). */
export async function approvedVerses(admin: {
  from(table: string): any; // eslint-disable-line @typescript-eslint/no-explicit-any
}): Promise<Set<string>> {
  try {
    const { data, error } = await admin.from('verse_approvals').select('ref');
    return error || !Array.isArray(data) ? new Set() : new Set((data as { ref: string }[]).map((r) => r.ref));
  } catch {
    return new Set();
  }
}

/** The library the functions use: approved verses only, minus those removed from a topic. */
export async function servedLibrary<L extends Library>(library: L, admin: Parameters<typeof removedVerses>[0]): Promise<L> {
  const [removed, approved] = await Promise.all([removedVerses(admin), approvedVerses(admin)]);
  const kept = onlyApproved(library, approved);
  const gone = new Set(removed.map((r) => `${r.category}|${r.ref}`));
  const categories: Record<string, LibraryCategory> = {};
  for (const [id, c] of Object.entries(kept.categories)) {
    const refs = c.refs.filter((r) => !gone.has(`${id}|${r}`));
    if (refs.length) categories[id] = { ...c, refs };
  }
  return { ...kept, categories } as L;
}

/**
 * A pre-written prayer whose verse is in the (approved) library: from the picked topic if possible, then from
 * her other topics, then any. Each prayer was written for its own verse, so it is never paired with another one.
 * Null only if no pre-written prayer has an approved verse yet.
 */
export function chooseFallback<F extends { category: string; ref: string }>(
  fallbacks: readonly F[],
  library: Library,
  prefer: string,
  categories: readonly string[],
  random: () => number = Math.random,
): F | null {
  const usable = fallbacks.filter((f) => library.categories[f.category]?.refs.includes(f.ref));
  for (const pool of [usable.filter((f) => f.category === prefer), usable.filter((f) => categories.includes(f.category)), usable]) {
    if (pool.length) return pool[Math.floor(random() * pool.length)];
  }
  return null;
}
