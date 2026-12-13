/**
 * Ask for Wisdom: the whole request, independent of Deno so it can be tested.
 *
 * Order (Barbara, 2026-12-06): safety first, for everyone. A Level 2 question shows the support screen
 * before any paywall or limit. Then membership (non-members see an invitation with a sample answer),
 * then 3 answers a day. Her question is never stored or logged here; only a 'wisdom' row in ai_calls
 * counts the answer.
 */
import { checkSafety, type Level, type SafetyAi } from './safety.ts';
import { withTimeout, type Review } from './generate.ts';
import { hasAccess } from './plans.ts';
import type { Library } from './picker.ts';
import type { VerseMap } from './scripture.ts';
import type { AiKind } from './dailyPrayer.ts';
import { FALLBACK_WISDOM, WISDOM_DAILY, cleanQuestion, libraryRefs, toAnswer, wisdomProblems, type WisdomAnswer, type WisdomDraft } from './wisdom.ts';

export type WisdomAi = SafetyAi & {
  /** `refs`: the approved verses it may choose from (only verses Barbara approved are ever shown). */
  wisdom(question: string, refs: string[]): Promise<WisdomDraft>;
  reviewWisdom(question: string, verses: { ref: string; text: string }[], d: WisdomDraft): Promise<Review>;
};

export type WisdomStore = {
  userFromToken(token: string): Promise<string | null>;
  hasConsent(userId: string): Promise<boolean>;
  /** Stripe status, or 'gift' during a code year (membership_status()). */
  membershipStatus(userId: string): Promise<string | null>;
  countSince(userId: string, kind: AiKind | 'all', since: Date): Promise<number>;
  logAiCalls(userId: string, kinds: AiKind[]): Promise<void>;
};

export type WisdomDeps = {
  store: WisdomStore;
  ai: WisdomAi | null;
  library: Library;
  verses: VerseMap;
  now?: () => Date;
  random?: () => number;
  /** All AI requests per user per rolling 24 hours (shared with prayers and prompts). */
  dailyAiLimit?: number;
  aiBudgetMs?: number;
};

export type WisdomResponse =
  | { status: 'ok'; answer: WisdomAnswer; level: Level }
  | { status: 'crisis' }
  | { status: 'paywall'; level: Level }
  | { status: 'limit'; level: Level };

const json = (status: number, body: unknown, headers: Record<string, string>) =>
  new Response(JSON.stringify(body), { status, headers: { ...headers, 'Content-Type': 'application/json' } });

/**
 * A pre-written answer. Its verses are shown only if Barbara approved them: one whose verses are all approved
 * if there is one, otherwise any, without the verses that aren't approved yet.
 */
export function fallbackWisdom(library: Library, verses: Record<string, string>, random: () => number = Math.random): WisdomAnswer {
  const allowed = new Set(libraryRefs(library));
  const full = FALLBACK_WISDOM.filter((f) => f.verse_refs.every((r) => allowed.has(r)));
  const pool = full.length ? full : FALLBACK_WISDOM;
  const f = pool[Math.floor(random() * pool.length)];
  return toAnswer({ ...f, verse_refs: f.verse_refs.filter((r) => allowed.has(r)) }, verses, 'fallback');
}

/** Write → rule checks → review → one more try. null if no good answer. */
export async function writeWisdom(
  question: string,
  ai: WisdomAi,
  deps: Pick<WisdomDeps, 'library' | 'verses'>,
  used: AiKind[],
  attempts = 2,
): Promise<WisdomAnswer | null> {
  const refs = libraryRefs(deps.library);
  if (refs.length < 2) return null; // not enough approved verses yet: a pre-written answer instead
  const allowed = new Set(refs);
  for (let n = 0; n < attempts; n++) {
    try {
      const d = await ai.wisdom(question, refs);
      if (wisdomProblems(d, allowed).length) continue;
      const answer = toAnswer(d, deps.verses, 'ai');
      used.push('check');
      const review = await ai.reviewWisdom(question, answer.verses, d);
      if (review.pass) return answer;
    } catch {
      // try again, then fall back
    }
  }
  return null;
}

export async function handleWisdom(req: Request, deps: WisdomDeps, cors: Record<string, string> = {}): Promise<Response> {
  const now = deps.now ?? (() => new Date());
  const random = deps.random ?? Math.random;
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (req.method !== 'POST') return json(405, { error: 'method' }, cors);

  const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  const userId = token ? await deps.store.userFromToken(token) : null;
  if (!userId) return json(401, { error: 'signed out' }, cors);

  let body: { question?: unknown };
  try {
    body = await req.json();
  } catch {
    return json(400, { error: 'body' }, cors);
  }
  const question = cleanQuestion(body.question);
  if (!question) return json(400, { error: 'question' }, cors);

  // Typed words need her health data consent (SAFETY AND LEGAL 2).
  if (!(await deps.store.hasConsent(userId))) return json(403, { error: 'consent' }, cors);

  // 1. Safety, for everyone, before anything else.
  const level = await checkSafety(question, deps.ai);
  if (level === 2) return json(200, { status: 'crisis' } satisfies WisdomResponse, cors);

  // 2. Membership.
  if (!hasAccess(await deps.store.membershipStatus(userId))) return json(200, { status: 'paywall', level } satisfies WisdomResponse, cors);

  // 3. Three answers a day.
  const since = new Date(now().getTime() - 24 * 3600 * 1000);
  if ((await deps.store.countSince(userId, 'wisdom', since)) >= WISDOM_DAILY) {
    return json(200, { status: 'limit', level } satisfies WisdomResponse, cors);
  }

  const used: AiKind[] = ['wisdom'];
  let answer: WisdomAnswer | null = null;
  const aiAllowed = deps.ai !== null && (await deps.store.countSince(userId, 'all', since)) < (deps.dailyAiLimit ?? 20);
  if (aiAllowed && deps.ai) {
    answer = await withTimeout(writeWisdom(question, deps.ai, deps, used), deps.aiBudgetMs ?? 30000, 'wisdom').catch(() => null);
  }
  if (!answer) answer = fallbackWisdom(deps.library, deps.verses, random);
  await deps.store.logAiCalls(userId, used);
  return json(200, { status: 'ok', answer, level } satisfies WisdomResponse, cors);
}

/** The real store, using a Supabase client with the service role (server only). */
export function supabaseWisdomStore(admin: {
  auth: { getUser(token: string): Promise<{ data: { user: { id: string } | null }; error: unknown }> };
  from(table: string): any; // eslint-disable-line @typescript-eslint/no-explicit-any
  rpc(fn: string, args?: Record<string, unknown>): PromiseLike<{ data: unknown; error: unknown }>;
}): WisdomStore {
  return {
    async userFromToken(token) {
      const { data, error } = await admin.auth.getUser(token);
      return error || !data.user ? null : data.user.id;
    },
    async hasConsent(userId) {
      const { data, error } = await admin.rpc('has_health_consent', { p_user: userId });
      if (error) throw error;
      return data === true;
    },
    async membershipStatus(userId) {
      const { data, error } = await admin.rpc('membership_status', { p_user: userId });
      if (error) throw error;
      return (data as string | null) ?? null;
    },
    async countSince(userId, kind, since) {
      let q = admin.from('ai_calls').select('id', { count: 'exact', head: true }).eq('user_id', userId).gte('created_at', since.toISOString());
      if (kind !== 'all') q = q.eq('kind', kind);
      const { count, error } = await q;
      if (error) throw error;
      return count ?? 0;
    },
    async logAiCalls(userId, kinds) {
      const { error } = await admin.from('ai_calls').insert(kinds.map((kind) => ({ user_id: userId, kind })));
      if (error) throw error;
    },
  };
}
