/**
 * "Your week with God", the Sunday look-back (Barbara, 2026-12-02 and 2026-12-06). Shared by the
 * app and the weekly-recap function: plain TypeScript, no Deno or browser APIs.
 *
 * A magazine of pages she opens in any order. Pages, in order (empty ones are left out entirely):
 *   word      Your week in a word (always)
 *   carried   What you carried: her themes, plus "He hasn't forgotten these." with at most her 2 most
 *             recent open prayer requests (only if she has any)
 *   prayers   Your prayers: "Every prayer, heard." and a prayer she saved (only if she saved one)
 *   win       A win worth celebrating (only if there was one)
 *   answered  What God did: answered prayers and Thank entries (only if any)
 *   verse     A verse for the week (always)
 *   write     Write back: opens the journal (always)
 * Never a count of prayers or days, never missed days or streaks.
 */
import { BANNED } from './validate.ts';

export type PageKey = 'word' | 'carried' | 'prayers' | 'win' | 'answered' | 'verse' | 'write';

/** What the weekly-recap function stores (AI-written, or the fallbacks below). */
export type RecapAi = {
  week_start: string;
  word: string;
  blessing: string;
  themes_title: string | null;
  themes_body: string | null;
  win_title: string | null;
  win_body: string | null;
  verse_ref: string;
  verse_category: string;
  source: 'ai' | 'fallback';
  seen_pages?: string[];
};

/** Her own rows for the week, read on her phone through RLS (never sent to the AI). */
export type RecapOwn = {
  /** The word she tapped in her verses most this week (most recent on a tie), if any. */
  highlightedWord: string | null;
  /** First sentence of a prayer she saved this week, if any. */
  savedPrayer: string | null;
  /** Open prayer requests, newest first (requests from locked entries already left out). */
  openRequests: string[];
  /** Answered prayers and Thank entries from this week, as short lines (locked entries left out). */
  answered: string[];
};

export type RecapPage = {
  key: PageKey;
  num: string;
  label: string;
  kicker: string;
  title?: string;
  body?: string;
  verseRef?: string;
  list?: string[];
  section?: { head: string; items: string[] };
  /** Written by AI: shows "Written with AI, grounded in Scripture." */
  ai?: boolean;
};

export const WRITE_BACK_PROMPT = 'What will you carry into this week?';
export const REQUESTS_HEAD = 'He hasn’t forgotten these.';

/** The pages for her week, numbered in order, with empty pages left out. */
export function buildPages(ai: RecapAi, own: RecapOwn): RecapPage[] {
  const aiWritten = ai.source === 'ai';
  const word = (own.highlightedWord ?? ai.word).trim();
  const pages: (Omit<RecapPage, 'num'> | null)[] = [
    { key: 'word', label: 'Your week in a word', kicker: 'In a word', title: `${capitalize(word)}.`, body: ai.blessing, ai: aiWritten },
    ai.themes_title
      ? {
          key: 'carried',
          label: 'What you carried',
          kicker: 'Carried',
          title: ai.themes_title,
          body: ai.themes_body ?? undefined,
          ai: aiWritten,
          section: own.openRequests.length ? { head: REQUESTS_HEAD, items: own.openRequests.slice(0, 2) } : undefined,
        }
      : null,
    own.savedPrayer ? { key: 'prayers', label: 'Your prayers', kicker: 'Prayers', title: 'Every prayer, heard.', body: `One you saved: “${own.savedPrayer}”` } : null,
    ai.win_title ? { key: 'win', label: 'A win worth celebrating', kicker: 'The win', title: ai.win_title, body: ai.win_body ?? undefined, ai: aiWritten } : null,
    own.answered.length ? { key: 'answered', label: 'What God did', kicker: 'Answered', title: 'He answered.', list: own.answered.slice(0, 4) } : null,
    { key: 'verse', label: 'A verse for the week', kicker: 'The verse', verseRef: ai.verse_ref },
    { key: 'write', label: 'Write back', kicker: 'Your journal', title: WRITE_BACK_PROMPT, body: 'A sentence is enough. You can come back to it anytime.' },
  ];
  return pages.filter((p): p is Omit<RecapPage, 'num'> => p !== null).map((p, i) => ({ ...p, num: String(i + 1).padStart(2, '0') }));
}

const NUMBER_WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

/** "Your week, in six short pages. Read them in any order." */
export function coverLine(pageCount: number): string {
  const n = NUMBER_WORDS[pageCount];
  return n ? `Your week, in ${n} short pages. Read them in any order.` : 'Your week, in a few short pages. Read them in any order.';
}

const capitalize = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

/** The first sentence of a prayer, for "One you saved". */
export function firstSentence(text: string, max = 140): string {
  const t = text.replace(/\s+/g, ' ').trim();
  const m = t.match(/^.+?[.!?](?=\s|$)/);
  const s = (m ? m[0] : t).trim();
  return s.length > max ? `${s.slice(0, max - 1).replace(/\s+\S*$/, '')}…` : s;
}

/** The most-tapped word this week; the most recent wins a tie. Words come newest first. */
export function weekWord(words: { word: string }[]): string | null {
  const counts = new Map<string, { n: number; first: number; word: string }>();
  words.forEach((w, i) => {
    const k = w.word.trim().toLowerCase();
    if (!k) return;
    const c = counts.get(k);
    if (c) c.n += 1;
    else counts.set(k, { n: 1, first: i, word: w.word.trim() });
  });
  let best: { n: number; first: number; word: string } | null = null;
  for (const c of counts.values()) if (!best || c.n > best.n || (c.n === best.n && c.first < best.first)) best = c;
  return best?.word ?? null;
}

/* ---------- Dates (her local calendar; weeks run Monday to Sunday) ---------- */

const parse = (d: string) => new Date(`${d}T12:00:00Z`);
const fmt = (d: Date) => d.toISOString().slice(0, 10);
export const addDays = (d: string, n: number) => fmt(new Date(parse(d).getTime() + n * 86400000));
const isoDow = (d: string) => ((parse(d).getUTCDay() + 6) % 7) + 1; // Monday 1 … Sunday 7

export const mondayOf = (d: string) => addDays(d, 1 - isoDow(d));

/**
 * The week whose look-back is offered today: on Sunday the week ending today, on Monday and Tuesday
 * the week that ended on Sunday. Null Wednesday to Saturday (the card isn't shown).
 */
export function recapWeekFor(today: string): string | null {
  const dow = isoDow(today);
  if (dow === 7) return mondayOf(today);
  if (dow === 1 || dow === 2) return mondayOf(addDays(today, -7));
  return null;
}

/** "Nov 30 – Dec 6" */
export function weekLabel(weekStart: string): string {
  const f = (d: string) => parse(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  return `${f(weekStart)} – ${f(addDays(weekStart, 6))}`;
}

/** Issue number: weeks since she joined (her first week is No. 1). */
export function issueNumber(weekStart: string, joinedOn: string | null): number {
  if (!joinedOn) return 1;
  const weeks = Math.round((parse(weekStart).getTime() - parse(mondayOf(joinedOn)).getTime()) / (7 * 86400000));
  return Math.max(1, weeks + 1);
}

export function isMonday(d: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(parse(d).getTime()) && fmt(parse(d)) === d && isoDow(d) === 1;
}

/* ---------- Without AI, or when a draft fails: words chosen ahead of time ---------- */

/** A steady word for her most-carried category, when she tapped no word in her verses. */
export const CATEGORY_WORDS: Record<string, string> = {
  money: 'Provision',
  loneliness: 'Near',
  'co-parenting': 'Peace',
  exhaustion: 'Rest',
  kids: 'Entrusted',
  fear: 'Trust',
  'mom-guilt': 'Grace',
  strength: 'Strength',
  decision: 'Wisdom',
  win: 'Joy',
  gratitude: 'Thankful',
  rest: 'Rest',
  'something-else': 'Held',
};

/** How each category reads in "What you carried" (personalization off). */
export const CATEGORY_THEMES: Record<string, string> = {
  money: 'money worries',
  loneliness: 'loneliness',
  'co-parenting': 'co-parenting',
  exhaustion: 'exhaustion',
  kids: 'worry for your kids',
  fear: 'fear',
  'mom-guilt': 'mom guilt',
  strength: 'needing strength',
  decision: 'a hard decision',
  win: 'a win',
  gratitude: 'gratitude',
  rest: 'rest',
};

export const FALLBACK_BLESSINGS = [
  'You brought your days to God, the full ones and the tired ones. He was with you in every one.',
  'You came to Him this week with what you had. That is faithfulness, and He sees it.',
  'On busy mornings and long nights, you made room for God. He is glad you came.',
  'You kept turning toward Him this week. That quiet turning is what faithfulness looks like.',
  'You gave this week to God as it came. He held all of it, and He holds you still.',
];

export const FALLBACK_THEMES_BODY = 'You brought these to God this week, instead of holding them alone.';

export const FALLBACK_WINS: { title: string; body: string }[] = [
  { title: 'Something to celebrate.', body: 'This week you brought a good thing to God. He delights in your good days too.' },
  { title: 'A good thing happened.', body: 'You stopped to thank Him for it. That is worth remembering on a hard day.' },
  { title: 'Joy, this week.', body: 'You noticed what God gave you and brought it back to Him with thanks.' },
  { title: 'A step forward.', body: 'Small or large, it mattered. He was in it with you.' },
  { title: 'Worth celebrating.', body: 'You let yourself be glad this week. God was glad with you.' },
];

/** Most-chosen first; ties keep the order she chose them. */
export function topCategories(perPrayer: string[][]): string[] {
  const counts = new Map<string, number>();
  for (const cats of perPrayer) for (const c of cats) counts.set(c, (counts.get(c) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([c]) => c);
}

/** "Exhaustion, fear and worry for your kids." from her categories (at most 3). */
export function themesTitleFrom(phrases: string[]): string | null {
  const p = phrases.filter(Boolean).slice(0, 3);
  if (!p.length) return null;
  const joined = p.length === 1 ? p[0] : `${p.slice(0, -1).join(', ')} and ${p[p.length - 1]}`;
  return `${capitalize(joined)}.`;
}

/** A stable pick from a list (so a fallback doesn't change if the page is reloaded). */
export function pickStable<T>(list: T[], seed: string): T {
  let h = 7;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return list[h % list.length];
}

/* ---------- Rule checks on every AI-written recap line ---------- */

const RECAP_BANNED: RegExp[] = [
  ...BANNED,
  /\d/, // never a count
  /\b(one|two|three|four|five|six|seven|eight|nine|ten|once|twice) (times?|days?|prayers?|entries|nights?|mornings?)\b/i,
  /\b(streak|missed|skipped|didn'?t|failed|fell behind)\b/i,
  /\b(crisis|concerning|flagged|detected)\b/i,
  /\b(should|must|need to|ought)\b/i,
  /(^|[\s“"])I(?=[\s’'])/, // never speaks as "I"
  /\b(came boldly|come boldly \d)\b/i,
  /["“”]/, // never quotes her
];

export function recapProblems(text: string | null | undefined, maxWords = 45): string[] {
  if (text == null) return [];
  const t = text.trim();
  const problems: string[] = [];
  if (!t) problems.push('empty');
  if (t.split(/\s+/).length > maxWords) problems.push('too long');
  for (const re of RECAP_BANNED) if (re.test(t)) problems.push(`not allowed: ${re.source}`);
  return problems;
}
