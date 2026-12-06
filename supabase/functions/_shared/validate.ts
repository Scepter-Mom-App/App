/**
 * Rule checks that run on every AI prayer before the AI safety review. Cheap, strict and
 * deterministic: anything that fails here is regenerated or replaced with a fallback.
 */
import { BOOKS } from './scripture.ts';

export type Draft = { prayer: string; step: string };

const BOOK_NAMES = [...new Set(BOOKS.flatMap((b) => [b.name, b.display ?? b.name]).concat(['Song of Solomon']))]
  .sort((a, b) => b.length - a.length)
  .map((n) => n.replace(/ /g, '\\s+'));
// A book name followed by a chapter number ("Psalm 23", "John 3:16"). Case-sensitive: book names are capitalized.
const REF_RE = new RegExp(`\\b(${BOOK_NAMES.join('|')})\\s+\\d+(?::\\d+(?:-\\d+)?)?`, 'g');

/** Bible references written in a text ("Psalm 23", "John 3:16"). */
export function bibleReferences(text: string): string[] {
  return [...text.matchAll(REF_RE)].map((m) => m[0]);
}

export const BANNED: RegExp[] = [
  /\b(make|making) (me|you|us) (rich|wealthy)\b/i,
  /\bfinancial (breakthrough|blessing|increase|harvest)\b/i,
  /\b(sow|plant) a seed\b/i,
  /\bGod (told|showed) me\b/i,
  /\bI (prophesy|declare and decree)\b/i,
  /\b(God'?s|your) (specific )?will for (my|your) life is\b/i,
  /\byou (should|must) (leave|divorce|sue|quit)\b/i,
  /\b(diagnos\w*|medication|dosage|prescri\w*|lawyer|attorney)\b/i,
  // NEVER "THERAPY" (Barbara, 2026-12-02): Scepter is a prayer and Scripture app.
  /\b(therap(y|ies|ist|ists|eutic)|counsel(l)?(ing|or|ors)|mental[- ]health support|treatments?)\b/i,
  // No persona: never the AI speaking about itself.
  /\b(as an ai|i'?m an ai|i am an ai|language model|i'?m (always )?here for you|i care about you)\b/i,
  /\bYahweh\b/,
];

const norm = (s: string) => s.toLowerCase().replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();

export function validateDraft(d: Draft, _verseRef: string, verseText: string): string[] {
  const problems: string[] = [];
  const prayer = (d.prayer ?? '').trim();
  const step = (d.step ?? '').trim();
  const words = prayer.split(/\s+/).filter(Boolean).length;

  if (words < 110 || words > 190) problems.push(`prayer is ${words} words`);
  if (!/^Lord\b/.test(prayer)) problems.push('prayer must begin with "Lord"');
  if (!/Amen\.$/.test(prayer)) problems.push('prayer must end with "Amen."');

  // No Bible references at all: the verse's reference is shown above the prayer, never inside it.
  for (const m of prayer.matchAll(REF_RE)) problems.push(`contains a Bible reference: ${m[0]}`);

  // Anything in quotation marks of 5+ words must come from today's verse.
  const verse = norm(verseText);
  for (const m of prayer.matchAll(/[“"]([^”"]+)[”"]/g)) {
    const q = norm(m[1]);
    if (q.split(' ').length >= 5 && !verse.includes(q)) problems.push('quotes words that are not in today’s verse');
  }

  for (const re of BANNED) if (re.test(prayer) || re.test(step)) problems.push(`not allowed: ${re.source}`);

  if (step.length < 10 || step.length > 220) problems.push('step must be one short sentence');
  if (/\n/.test(step) || (step.match(/[.!?](\s|$)/g) ?? []).length > 1) problems.push('step must be a single sentence');

  return problems;
}
