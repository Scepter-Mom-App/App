/**
 * The weekly-recap request, "Your week with God" (Barbara, 2026-12-02 and 2026-12-06). Kept free of Deno
 * APIs so it can be tested; supabase/functions/weekly-recap/index.ts wires it to the database and Claude.
 *
 * POST { week_start: "YYYY-MM-DD" (a Monday) }
 * ->   { recap: RecapAi } or { recap: null, reason: "quiet" | "membership" }
 *
 * Writes only the AI-written parts of the week once (word, blessing, what she carried, a win, the verse)
 * and stores them; later calls return the stored week. Everything built from her own rows (a prayer she
 * saved, answered prayers, open requests) is read on her phone through RLS and never sent here.
 * Themes come from AI themes of UNLOCKED entries only with personalization on (personalization_journal());
 * otherwise from the categories she chose. Every AI line passes the rule checks and the second review;
 * otherwise words chosen ahead of time are used. Never a count, never a missed day.
 */
import { hasAccess } from './plans.ts';
import { withTimeout } from './generate.ts';
import type { AiKind } from './dailyPrayer.ts';
import { pickVerse, usableCategories, type Library } from './picker.ts';
import {
  CATEGORY_THEMES,
  CATEGORY_WORDS,
  FALLBACK_BLESSINGS,
  FALLBACK_THEMES_BODY,
  FALLBACK_WINS,
  addDays,
  isMonday,
  pickStable,
  recapProblems,
  themesTitleFrom,
  topCategories,
  type RecapAi,
} from './recap.ts';

export type RecapDraft = {
  word: string;
  blessing: string;
  themes_title: string;
  themes_body: string;
  win_title: string;
  win_body: string;
};

export type RecapAiDeps = {
  themes(entries: string[]): Promise<string[]>;
  recap(i: { themes: string[]; suggestedWord: string; win: boolean }): Promise<RecapDraft>;
  reviewRecap(d: RecapDraft): Promise<{ pass: boolean; problems: string[] }>;
};

export type WeekPrayer = { categories: string[]; celebration: boolean };

export type RecapStore = {
  userFromToken(token: string): Promise<string | null>;
  membershipStatus(userId: string): Promise<string | null>;
  personalizationEnabled(userId: string): Promise<boolean>;
  /** Her daily prayers in the week (categories and whether it was a celebrating day; no text). */
  weekPrayers(userId: string, start: string, end: string): Promise<WeekPrayer[]>;
  /** recap_journal_week(): her UNLOCKED entries' dates and categories that week (no text). */
  journalWeek(userId: string, start: string): Promise<{ categories: string[] }[]>;
  /** personalization_journal(): unlocked entries, only with personalization on. */
  journalForPersonalization(userId: string, since: string): Promise<{ entry_date: string; body: string }[]>;
  recapFor(userId: string, weekStart: string): Promise<RecapAi | null>;
  pastRecapVerses(userId: string): Promise<{ verse_category: string; verse_ref: string }[]>;
  /** Inserts the week; returns false if it already existed (another request won). */
  insertRecap(userId: string, row: RecapAi): Promise<boolean>;
  aiCallsSince(userId: string, since: Date): Promise<number>;
  logAiCalls(userId: string, kinds: AiKind[]): Promise<void>;
};

export type RecapDeps = {
  store: RecapStore;
  ai: RecapAiDeps | null;
  library: Library;
  now?: () => Date;
  dailyAiLimit?: number;
  timeoutMs?: number;
  random?: () => number;
};

const json = (status: number, body: unknown, headers: Record<string, string>) =>
  new Response(JSON.stringify(body), { status, headers: { ...headers, 'Content-Type': 'application/json' } });


/** The look-back is offered Sunday to Tuesday; allow for time zones on either side. */
export function weekIsOpen(weekStart: string, now: Date): boolean {
  if (!isMonday(weekStart)) return false;
  const today = now.toISOString().slice(0, 10);
  const end = addDays(weekStart, 6);
  return end <= addDays(today, 1) && end >= addDays(today, -10);
}

const ONE_WORD = /^[A-Z][a-z]{1,19}$/;

export function draftProblems(d: RecapDraft, win: boolean): string[] {
  const p: string[] = [];
  if (!ONE_WORD.test(d.word.trim())) p.push('word');
  p.push(...recapProblems(d.blessing, 45), ...recapProblems(d.themes_title, 12), ...recapProblems(d.themes_body, 30));
  if (win) p.push(...recapProblems(d.win_title, 12), ...recapProblems(d.win_body, 35));
  return p;
}

export async function handleWeeklyRecap(req: Request, deps: RecapDeps, cors: Record<string, string> = {}): Promise<Response> {
  const now = deps.now ?? (() => new Date());
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (req.method !== 'POST') return json(405, { error: 'method' }, cors);

  const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  const userId = token ? await deps.store.userFromToken(token) : null;
  if (!userId) return json(401, { error: 'signed out' }, cors);

  let body: { week_start?: unknown };
  try {
    body = await req.json();
  } catch {
    return json(400, { error: 'body' }, cors);
  }
  const weekStart = typeof body.week_start === 'string' ? body.week_start : '';
  if (!isMonday(weekStart)) return json(400, { error: 'week' }, cors);

  const { store } = deps;
  // Already written: the same week every time she opens it (former members can still read theirs).
  const existing = await store.recapFor(userId, weekStart);
  if (existing) return json(200, { recap: existing }, cors);

  if (!weekIsOpen(weekStart, now())) return json(400, { error: 'week' }, cors);
  if (!hasAccess(await store.membershipStatus(userId))) return json(200, { recap: null, reason: 'membership' }, cors);

  const end = addDays(weekStart, 6);
  const [prayers, journal] = await Promise.all([store.weekPrayers(userId, weekStart, end), store.journalWeek(userId, weekStart)]);
  // Only if she prayed or wrote that week.
  if (!prayers.length && !journal.length) return json(200, { recap: null, reason: 'quiet' }, cors);

  const known = (c: string) => Boolean(deps.library.categories[c]);
  const cats = topCategories([...prayers.map((p) => p.categories), ...journal.map((j) => j.categories)]).filter(known);
  const top = cats.find((c) => c !== 'win' && c !== 'gratitude') ?? cats[0] ?? 'something-else';
  const win = prayers.some((p) => p.celebration) || cats.includes('win');
  const categoryPhrases = cats.map((c) => CATEGORY_THEMES[c]).filter((t): t is string => Boolean(t) && t !== 'a win');

  // No approved verse yet (Barbara approves them on Admin > Verses): no look-back rather than an unreviewed verse.
  if (!usableCategories([top], deps.library).length) return json(200, { recap: null, reason: 'quiet' }, cors);
  const verse = pickVerse([top], deps.library, await store.pastRecapVerses(userId), deps.random);
  const seed = `${userId}:${weekStart}`;
  const fallbackWin = pickStable(FALLBACK_WINS, seed);
  const fallbackTitle = themesTitleFrom(categoryPhrases);
  let row: RecapAi = {
    week_start: weekStart,
    word: CATEGORY_WORDS[top] ?? 'Held',
    blessing: pickStable(FALLBACK_BLESSINGS, seed),
    themes_title: fallbackTitle,
    themes_body: fallbackTitle ? FALLBACK_THEMES_BODY : null,
    win_title: win ? fallbackWin.title : null,
    win_body: win ? fallbackWin.body : null,
    verse_ref: verse.ref,
    verse_category: verse.category,
    source: 'fallback',
  };

  const ai = deps.ai;
  const used: AiKind[] = [];
  const timeout = deps.timeoutMs ?? 15000;
  const since = new Date(now().getTime() - 24 * 3600 * 1000);
  if (ai && (await store.aiCallsSince(userId, since)) < (deps.dailyAiLimit ?? 20)) {
    try {
      let themes = categoryPhrases;
      if (await store.personalizationEnabled(userId)) {
        const entries = (await store.journalForPersonalization(userId, weekStart)).filter((e) => e.entry_date <= end).map((e) => e.body);
        if (entries.length) {
          used.push('themes');
          const found = await withTimeout(ai.themes(entries), timeout, 'themes');
          if (found.length) themes = found;
        }
      }
      if (themes.length) {
        for (let attempt = 0; attempt < 2; attempt++) {
          used.push('recap');
          const raw = await withTimeout(ai.recap({ themes, suggestedWord: row.word, win }), timeout, 'recap');
          const d: RecapDraft = {
            word: String(raw.word ?? '').trim(),
            blessing: String(raw.blessing ?? '').trim(),
            themes_title: String(raw.themes_title ?? '').trim(),
            themes_body: String(raw.themes_body ?? '').trim(),
            win_title: String(raw.win_title ?? '').trim(),
            win_body: String(raw.win_body ?? '').trim(),
          };
          if (draftProblems(d, win).length) continue;
          used.push('check');
          const review = await withTimeout(ai.reviewRecap(d), timeout, 'recap review');
          if (!review.pass) continue;
          row = {
            ...row,
            word: d.word,
            blessing: d.blessing,
            themes_title: d.themes_title,
            themes_body: d.themes_body,
            win_title: win ? d.win_title : null,
            win_body: win ? d.win_body : null,
            source: 'ai',
          };
          break;
        }
      }
    } catch {
      // Words chosen ahead of time.
    } finally {
      if (used.length) await store.logAiCalls(userId, used).catch(() => {});
    }
  }

  const inserted = await store.insertRecap(userId, row);
  if (!inserted) {
    const stored = await store.recapFor(userId, weekStart);
    if (stored) return json(200, { recap: stored }, cors);
  }
  return json(200, { recap: { ...row, seen_pages: [] } }, cors);
}
