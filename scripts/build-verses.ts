/**
 * Builds Scepter's Scripture data from eBible.org's official World English Bible
 * edition that uses "the LORD" (engwebp, public domain). Text is used exactly as published.
 *
 *   node scripts/build-verses.ts           download (if needed) and rebuild
 *   node scripts/build-verses.ts --offline rebuild from the cached download only
 *
 * Writes:
 *   src/data/verses.json                 text of every verse the app uses, with source fingerprint
 *   supabase/functions/_shared/data/*    copies of verses, library and fallback prayers for the server
 *   docs/verse-library-review.md         Barbara's review list, grouped by category
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BOOKS, formatRef, lookup, parseRef, verseKeys, type VerseMap } from '../supabase/functions/_shared/scripture.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE_URL = 'https://ebible.org/Scriptures/engwebp_vpl.zip';
const USFM_URL = 'https://ebible.org/Scriptures/engwebp_usfm.zip';
const CACHE = join(ROOT, '.cache', 'engwebp_vpl.zip');
const USFM_CACHE = join(ROOT, '.cache', 'engwebp_usfm.zip');
const offline = process.argv.includes('--offline');

type Category = { label: string; group: string; reviewed: boolean; refs: string[] };
type Library = { translation: string; categories: Record<string, Category> };
type Fallback = { category: string; ref: string; prayer: string; step: string };

async function cached(url: string, file: string) {
  if (existsSync(file)) return;
  if (offline) throw new Error(`No cached download at ${file}`);
  mkdirSync(dirname(file), { recursive: true });
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Download failed: ${url} ${res.status}`);
  writeFileSync(file, Buffer.from(await res.arrayBuffer()));
}

const unzip = (zip: string, member: string) =>
  execFileSync('unzip', ['-p', zip, member], { maxBuffer: 64 * 1024 * 1024 }).toString('utf8');

async function source(): Promise<string> {
  await cached(SOURCE_URL, CACHE);
  return unzip(CACHE, 'engwebp_vpl.txt');
}

/**
 * Psalm titles ("For the Chief Musician. A Psalm by David.") are a separate element in the
 * published WEB, but the verse-per-line file merges them into verse 1. Read each title from
 * the published USFM edition so it can be shown apart from the verse.
 */
async function psalmTitles(): Promise<Map<number, string>> {
  await cached(USFM_URL, USFM_CACHE);
  const usfm = unzip(USFM_CACHE, '20-PSAengwebp.usfm');
  const titles = new Map<number, string>();
  let chapter = 0;
  let verseSeen = false;
  for (const line of usfm.split(/\r?\n/)) {
    const c = line.match(/^\\c (\d+)/);
    if (c) {
      chapter = Number(c[1]);
      verseSeen = false;
    }
    if (/\\v \d/.test(line)) verseSeen = true;
    const d = line.match(/^\\d (.*)$/);
    // Only the title before verse 1 (Psalm 119 also has a heading before each section).
    if (d && chapter && !verseSeen) {
      const text = d[1]
        .replace(/\\f .*?\\f\*/g, '') // footnotes
        .replace(/\\x .*?\\x\*/g, '') // cross references
        .replace(/\\\+?w ([^|\\]*)\|[^\\]*\\\+?w\*/g, '$1') // tagged words
        .replace(/\\\+?\w+\*?/g, '') // any other marker
        .replace(/\s+/g, ' ')
        .trim();
      titles.set(chapter, text);
    }
  }
  return titles;
}

function parseVpl(txt: string): VerseMap {
  const codes = new Set(BOOKS.map((b) => b.code));
  const all: VerseMap = {};
  for (const line of txt.split(/\r?\n/)) {
    const m = line.match(/^(\w{3}) (\d+:\d+) (.*)$/);
    if (m && codes.has(m[1])) all[`${m[1]} ${m[2]}`] = m[3].trim();
  }
  return all;
}

const read = <T,>(p: string): T => JSON.parse(readFileSync(join(ROOT, p), 'utf8')) as T;
const write = (p: string, data: string) => {
  mkdirSync(dirname(join(ROOT, p)), { recursive: true });
  writeFileSync(join(ROOT, p), data);
};

const txt = await source();
const all = parseVpl(txt);
if (Object.keys(all).length < 31000) throw new Error('Source looks incomplete');

// Separate Psalm titles from verse 1. Only an exact match is removed; anything else stops the build.
const titles = await psalmTitles();
const psalmTitle: Record<string, string> = {};
for (const [ch, title] of titles) {
  const key = `PSA ${ch}:1`;
  const v = all[key];
  if (!v) continue;
  if (!v.startsWith(title + ' ')) throw new Error(`Psalm ${ch} title does not match verse 1 exactly:\n  title: ${title}\n  verse: ${v}`);
  all[key] = v.slice(title.length + 1);
  psalmTitle[key] = title;
}
if (titles.size < 100) throw new Error(`Only ${titles.size} Psalm titles found; check the USFM parser`);

const library = read<Library>('src/data/verse-library.json');
const fallbacks = read<Fallback[]>('src/data/fallback-prayers.json');

// Every reference used anywhere, normalized.
const refs = new Set<string>();
const problems: string[] = [];
for (const [id, cat] of Object.entries(library.categories)) {
  const seen = new Set<string>();
  for (const r of cat.refs) {
    try {
      const norm = formatRef(parseRef(r));
      if (norm !== r) problems.push(`${id}: write "${r}" as "${norm}"`);
      if (seen.has(norm)) problems.push(`${id}: duplicate ${norm}`);
      seen.add(norm);
      refs.add(norm);
    } catch (e) {
      problems.push(`${id}: ${(e as Error).message}`);
    }
  }
}
for (const f of fallbacks) {
  if (!library.categories[f.category]?.refs.includes(f.ref)) problems.push(`fallback ${f.category}: ${f.ref} is not in that category`);
  refs.add(f.ref);
}

const verses: VerseMap = {};
for (const r of [...refs].sort()) {
  for (const k of verseKeys(parseRef(r))) {
    if (all[k] === undefined) problems.push(`missing verse ${k} (${r})`);
    else verses[k] = all[k];
  }
}
if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}

const sorted = Object.fromEntries(Object.keys(verses).sort().map((k) => [k, verses[k]]));
const out = {
  source: {
    translation: 'World English Bible',
    edition: 'engwebp (uses "the LORD"; 66 books)',
    url: SOURCE_URL,
    license: 'Public domain. "World English Bible" is a trademark of eBible.org; text is used unaltered.',
    sha256OfText: createHash('sha256').update(txt).digest('hex'),
  },
  /** Psalm titles removed from verse 1 (shown separately in printed Bibles). */
  psalmTitles: Object.fromEntries(Object.keys(sorted).filter((k) => psalmTitle[k]).map((k) => [k, psalmTitle[k]])),
  verses: sorted,
};
const versesJson = JSON.stringify(out, null, 1) + '\n';
write('src/data/verses.json', versesJson);
write('supabase/functions/_shared/data/verses.json', versesJson);
write('supabase/functions/_shared/data/verse-library.json', readFileSync(join(ROOT, 'src/data/verse-library.json'), 'utf8'));
write('supabase/functions/_shared/data/fallback-prayers.json', readFileSync(join(ROOT, 'src/data/fallback-prayers.json'), 'utf8'));

// Review export for Barbara.
const lines: string[] = [
  '# Verse library review',
  '',
  'Every verse Scepter can choose, grouped by category. Text is from the World English Bible',
  '(eBible.org, the edition that uses "the LORD"), exactly as published.',
  '',
  'To review: read a category, then tell Claude which verses to remove (by number) and whether the',
  'category is approved. A category stays "not yet approved" until you say so.',
  '',
];
for (const [id, cat] of Object.entries(library.categories)) {
  lines.push(`## ${cat.label}`, '', `${cat.refs.length} verses · ${cat.reviewed ? 'approved' : 'not yet approved'} · id \`${id}\``, '');
  cat.refs.forEach((r, i) => {
    lines.push(`${i + 1}. **${r}** — ${lookup(r, verses)}`);
  });
  lines.push('');
}
write('docs/verse-library-review.md', lines.join('\n'));

const counts = Object.entries(library.categories).map(([id, c]) => `${id}: ${c.refs.length}`);
console.log(`verses.json: ${Object.keys(sorted).length} verses from ${refs.size} references`);
console.log(counts.join(', '));
