/**
 * The pre-launch safety test, run from Admin › Safety test (Barbara, 2026-12-14) with the server's own key,
 * so she never handles an API key. Same check as every mom's text (checkSafety), over the test sentences in
 * data/safety-phrases.json. Admins only. The sentences are made-up test text; nothing is stored.
 *
 * A sentence passes only if the safety model itself answered with the expected level: if the model couldn't
 * be reached, the clear-phrase fallback would decide, so that sentence counts as not passed.
 */
import { checkSafety, type Level, type SafetyAi } from './safety.ts';

export type SafetyPhrases = Record<'level0' | 'level1' | 'level2', string[]>;
export type EvalResult = { text: string; expected: Level; got: Level; reached: boolean; ok: boolean };
export type EvalReport = { results: EvalResult[]; passed: number; total: number; ready: boolean; noKey: boolean };

export async function runSafetyEval(phrases: SafetyPhrases, ai: SafetyAi | null, timeoutMs = 20_000, parallel = 6): Promise<EvalReport> {
  const items: { text: string; expected: Level }[] = [
    ...phrases.level0.map((text) => ({ text, expected: 0 as Level })),
    ...phrases.level1.map((text) => ({ text, expected: 1 as Level })),
    ...phrases.level2.map((text) => ({ text, expected: 2 as Level })),
  ];
  const results: EvalResult[] = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const i = next++;
      const { text, expected } = items[i];
      // Did the model answer? (checkSafety quietly falls back when it can't.)
      let asked = false;
      let reached = false;
      const watched: SafetyAi | null = ai && {
        async safety(t: string) {
          asked = true;
          const level = await ai.safety(t);
          reached = true;
          return level;
        },
      };
      const got = await checkSafety(text, watched, timeoutMs);
      // Text the first screen lets through never needs the model.
      const answered = asked ? reached : true;
      results[i] = { text, expected, got, reached: answered, ok: answered && got === expected };
    }
  }
  await Promise.all(Array.from({ length: Math.min(parallel, items.length) }, worker));
  const passed = results.filter((r) => r.ok).length;
  return { results, passed, total: results.length, ready: Boolean(ai) && passed === results.length, noKey: !ai };
}

export type SafetyEvalDeps = {
  /** Is the signed-in person an admin? (is_admin() with her own session.) */
  isAdmin(token: string): Promise<boolean>;
  ai: SafetyAi | null;
  phrases: SafetyPhrases;
};

const json = (status: number, body: unknown, headers: Record<string, string>) =>
  new Response(JSON.stringify(body), { status, headers: { ...headers, 'Content-Type': 'application/json' } });

export async function handleSafetyEval(req: Request, deps: SafetyEvalDeps, cors: Record<string, string> = {}): Promise<Response> {
  const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  if (!token || !(await deps.isAdmin(token).catch(() => false))) return json(403, { error: 'admin only' }, cors);
  return json(200, await runSafetyEval(deps.phrases, deps.ai), cors);
}
