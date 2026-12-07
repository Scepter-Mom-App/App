/**
 * Chooses today's verse.
 * Rule from the spec: never repeat a verse for the same user until every verse in that
 * category has been used. We count how often each verse in the chosen category has been
 * used and pick among the least-used ones.
 */
export type LibraryCategory = { label: string; group: string; reviewed: boolean; refs: string[] };
export type Library = { categories: Record<string, LibraryCategory> };
export type Used = { verse_category: string; verse_ref: string };

export type Pick = { category: string; ref: string; celebration: boolean };

/** Categories she chose that exist in the library; "something-else" if none. */
export function usableCategories(selected: string[], library: Library): string[] {
  const valid = [...new Set(selected)].filter((c) => library.categories[c]);
  return valid.length ? valid : ['something-else'];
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
    if (h.verse_category === category && counts.has(h.verse_ref)) counts.set(h.verse_ref, counts.get(h.verse_ref)! + 1);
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
