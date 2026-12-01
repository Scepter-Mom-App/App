/**
 * Bible references: parsing, formatting and lookup.
 * Shared by the app, the build script and the Supabase Edge Functions,
 * so it uses only plain TypeScript (no Node or Deno APIs).
 */

/** The 66 books, with eBible.org's VPL codes. `display` is the name used in references. */
export const BOOKS: { code: string; name: string; display?: string }[] = [
  { code: 'GEN', name: 'Genesis' }, { code: 'EXO', name: 'Exodus' }, { code: 'LEV', name: 'Leviticus' },
  { code: 'NUM', name: 'Numbers' }, { code: 'DEU', name: 'Deuteronomy' }, { code: 'JOS', name: 'Joshua' },
  { code: 'JDG', name: 'Judges' }, { code: 'RUT', name: 'Ruth' }, { code: '1SA', name: '1 Samuel' },
  { code: '2SA', name: '2 Samuel' }, { code: '1KI', name: '1 Kings' }, { code: '2KI', name: '2 Kings' },
  { code: '1CH', name: '1 Chronicles' }, { code: '2CH', name: '2 Chronicles' }, { code: 'EZR', name: 'Ezra' },
  { code: 'NEH', name: 'Nehemiah' }, { code: 'EST', name: 'Esther' }, { code: 'JOB', name: 'Job' },
  { code: 'PSA', name: 'Psalms', display: 'Psalm' }, { code: 'PRO', name: 'Proverbs' },
  { code: 'ECC', name: 'Ecclesiastes' }, { code: 'SOL', name: 'Song of Songs' }, { code: 'ISA', name: 'Isaiah' },
  { code: 'JER', name: 'Jeremiah' }, { code: 'LAM', name: 'Lamentations' }, { code: 'EZE', name: 'Ezekiel' },
  { code: 'DAN', name: 'Daniel' }, { code: 'HOS', name: 'Hosea' }, { code: 'JOE', name: 'Joel' },
  { code: 'AMO', name: 'Amos' }, { code: 'OBA', name: 'Obadiah' }, { code: 'JON', name: 'Jonah' },
  { code: 'MIC', name: 'Micah' }, { code: 'NAH', name: 'Nahum' }, { code: 'HAB', name: 'Habakkuk' },
  { code: 'ZEP', name: 'Zephaniah' }, { code: 'HAG', name: 'Haggai' }, { code: 'ZEC', name: 'Zechariah' },
  { code: 'MAL', name: 'Malachi' }, { code: 'MAT', name: 'Matthew' }, { code: 'MAR', name: 'Mark' },
  { code: 'LUK', name: 'Luke' }, { code: 'JOH', name: 'John' }, { code: 'ACT', name: 'Acts' },
  { code: 'ROM', name: 'Romans' }, { code: '1CO', name: '1 Corinthians' }, { code: '2CO', name: '2 Corinthians' },
  { code: 'GAL', name: 'Galatians' }, { code: 'EPH', name: 'Ephesians' }, { code: 'PHI', name: 'Philippians' },
  { code: 'COL', name: 'Colossians' }, { code: '1TH', name: '1 Thessalonians' },
  { code: '2TH', name: '2 Thessalonians' }, { code: '1TI', name: '1 Timothy' }, { code: '2TI', name: '2 Timothy' },
  { code: 'TIT', name: 'Titus' }, { code: 'PHM', name: 'Philemon' }, { code: 'HEB', name: 'Hebrews' },
  { code: 'JAM', name: 'James' }, { code: '1PE', name: '1 Peter' }, { code: '2PE', name: '2 Peter' },
  { code: '1JO', name: '1 John' }, { code: '2JO', name: '2 John' }, { code: '3JO', name: '3 John' },
  { code: 'JUD', name: 'Jude' }, { code: 'REV', name: 'Revelation' },
];

const BY_NAME = new Map<string, string>();
for (const b of BOOKS) {
  BY_NAME.set(b.name.toLowerCase(), b.code);
  if (b.display) BY_NAME.set(b.display.toLowerCase(), b.code);
}
BY_NAME.set('song of solomon', 'SOL');
const BY_CODE = new Map(BOOKS.map((b) => [b.code, b]));

export type Ref = { book: string; chapter: number; start: number; end: number };

/** "Psalm 23:1-3" -> { book: 'PSA', chapter: 23, start: 1, end: 3 }. Ranges stay within one chapter. */
export function parseRef(ref: string): Ref {
  const m = ref.trim().match(/^(.+?)\s+(\d+):(\d+)(?:-(\d+))?$/);
  if (!m) throw new Error(`Not a reference: "${ref}"`);
  const book = BY_NAME.get(m[1].toLowerCase());
  if (!book) throw new Error(`Unknown book in "${ref}"`);
  const chapter = Number(m[2]);
  const start = Number(m[3]);
  const end = m[4] ? Number(m[4]) : start;
  if (end < start || end - start > 7) throw new Error(`Bad verse range in "${ref}"`);
  return { book, chapter, start, end };
}

/** Canonical display form, e.g. "Psalm 23:1-3", "1 John 4:18". */
export function formatRef(r: Ref): string {
  const b = BY_CODE.get(r.book)!;
  const name = b.display ?? b.name;
  return `${name} ${r.chapter}:${r.start}${r.end > r.start ? `-${r.end}` : ''}`;
}

/** Keys into verses.json, one per verse: "PSA 23:1". */
export function verseKeys(r: Ref): string[] {
  const keys: string[] = [];
  for (let v = r.start; v <= r.end; v++) keys.push(`${r.book} ${r.chapter}:${v}`);
  return keys;
}

export type VerseMap = Record<string, string>;

/** The text of a reference, verses joined with a space. Throws if any verse is missing. */
export function lookup(ref: string, verses: VerseMap): string {
  return verseKeys(parseRef(ref))
    .map((k) => {
      const t = verses[k];
      if (t === undefined) throw new Error(`Missing verse ${k} for "${ref}"`);
      return t;
    })
    .join(' ');
}

/** Words the WEB prints in capitals for the divine name. Shown in small caps, spoken normally. */
export const DIVINE_NAME = /\b(LORD|GOD)(['’]S)?\b/g;

/** For speech synthesis: "the LORD" -> "the Lord". */
export function forSpeech(text: string): string {
  return text.replace(DIVINE_NAME, (_m, w: string, s?: string) => w[0] + w.slice(1).toLowerCase() + (s ? s.toLowerCase() : ''));
}
