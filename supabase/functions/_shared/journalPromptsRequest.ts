/**
 * The journal-prompts request (Barbara, 2026-12-02). Kept free of Deno APIs so it can be tested;
 * supabase/functions/journal-prompts/index.ts wires it to the database and Claude.
 *
 * POST { mode: "today" | "story", category: string, date: "YYYY-MM-DD" }
 * ->   { prompts: { kind, come, linger, third, rise }, source: "ai" | "library" }
 *
 * TODAY: the library prompts for her category, with the wording varied by the AI.
 * MY STORY (only with personalization on): shaped around broad themes from her recent UNLOCKED entries,
 * read only through personalization_journal(). Never quotes, never names specifics, never locked entries.
 * Every AI prompt must pass the rule checks and the second review; otherwise the library prompts are
 * used exactly as written.
 */
import { withTimeout } from './generate.ts';
import { libraryPrompts, promptProblems, type EntryPrompts } from './journalLibrary.ts';
import type { AiKind } from './dailyPrayer.ts';

export type PromptTriple = { linger: string; third: string; rise: string };

export type JournalPromptsAi = {
  themes(entries: string[]): Promise<string[]>;
  journalPrompts(i: { library: PromptTriple; kind: 'ask' | 'thank'; themes: string[] }): Promise<PromptTriple>;
  reviewPrompts(p: PromptTriple): Promise<{ pass: boolean; problems: string[] }>;
};

export type JournalPromptsStore = {
  userFromToken(token: string): Promise<string | null>;
  /** Membership status (trialing, active, past_due…) or null. */
  membershipStatus(userId: string): Promise<string | null>;
  personalizationEnabled(userId: string): Promise<boolean>;
  journalForPersonalization(userId: string, since: string): Promise<string[]>;
  aiCallsSince(userId: string, since: Date): Promise<number>;
  logAiCalls(userId: string, kinds: AiKind[]): Promise<void>;
};

export type JournalPromptsDeps = {
  store: JournalPromptsStore;
  ai: JournalPromptsAi | null;
  categories: string[];
  now?: () => Date;
  dailyAiLimit?: number;
  timeoutMs?: number;
};

const json = (status: number, body: unknown, headers: Record<string, string>) =>
  new Response(JSON.stringify(body), { status, headers: { ...headers, 'Content-Type': 'application/json' } });

const MEMBER = ['trialing', 'active', 'past_due'];

export async function handleJournalPrompts(req: Request, deps: JournalPromptsDeps, cors: Record<string, string> = {}): Promise<Response> {
  const now = deps.now ?? (() => new Date());
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (req.method !== 'POST') return json(405, { error: 'method' }, cors);

  const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  const userId = token ? await deps.store.userFromToken(token) : null;
  if (!userId) return json(401, { error: 'signed out' }, cors);

  let body: { mode?: unknown; category?: unknown };
  try {
    body = await req.json();
  } catch {
    return json(400, { error: 'body' }, cors);
  }
  const mode = body.mode === 'story' ? 'story' : 'today';
  const category = typeof body.category === 'string' && deps.categories.includes(body.category) ? body.category : 'something-else';
  const library = libraryPrompts(mode === 'story' ? 'something-else' : category);
  const fromLibrary = () => json(200, { prompts: library, source: 'library' }, cors);

  if (!deps.ai) return fromLibrary();
  if (!MEMBER.includes((await deps.store.membershipStatus(userId)) ?? '')) return fromLibrary();
  const since = new Date(now().getTime() - 24 * 3600 * 1000);
  if ((await deps.store.aiCallsSince(userId, since)) >= (deps.dailyAiLimit ?? 20)) return fromLibrary();

  const ai = deps.ai;
  const used: AiKind[] = [];
  const timeout = deps.timeoutMs ?? 12000;
  try {
    let themes: string[] = [];
    if (mode === 'story') {
      if (!(await deps.store.personalizationEnabled(userId))) return fromLibrary();
      const sinceDay = new Date(now().getTime() - 14 * 24 * 3600 * 1000).toISOString().slice(0, 10);
      const entries = await deps.store.journalForPersonalization(userId, sinceDay);
      if (entries.length) {
        used.push('themes');
        themes = await withTimeout(ai.themes(entries), timeout, 'themes');
      }
      if (!themes.length) return fromLibrary();
    }
    used.push('prompts');
    const draft = await withTimeout(
      ai.journalPrompts({ library: { linger: library.linger, third: library.third, rise: library.rise }, kind: library.kind, themes }),
      timeout,
      'journal prompts',
    );
    const triple: PromptTriple = { linger: String(draft.linger ?? '').trim(), third: String(draft.third ?? '').trim(), rise: String(draft.rise ?? '').trim() };
    if (Object.values(triple).some((t) => promptProblems(t).length)) return fromLibrary();
    used.push('check');
    const review = await withTimeout(ai.reviewPrompts(triple), timeout, 'prompt review');
    if (!review.pass) return fromLibrary();
    const prompts: EntryPrompts = { kind: library.kind, come: library.come, ...triple };
    return json(200, { prompts, source: 'ai' }, cors);
  } catch {
    return fromLibrary();
  } finally {
    if (used.length) await deps.store.logAiCalls(userId, used).catch(() => {});
  }
}
