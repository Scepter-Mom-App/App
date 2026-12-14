/**
 * The safety-check request (SAFETY AND LEGAL 1). Kept free of Deno APIs so it can be tested;
 * supabase/functions/safety-check/index.ts wires it to Supabase Auth and Claude.
 *
 * POST { text: string }  (Authorization: Bearer <her session>)  ->  { level: 0 | 1 | 2 }
 *
 * Her text is read only to choose the level and is never stored or logged here. The app saves
 * the level on her own entry (so the same entry doesn't bring up the support screen twice).
 */
import { checkSafety, type SafetyAi } from './safety.ts';
import { handleSafetyEval, type SafetyEvalDeps } from './safetyEval.ts';

export type SafetyCheckDeps = {
  userFromToken(token: string): Promise<string | null>;
  ai: SafetyAi | null;
  /** Admin › Safety test: POST { action: 'eval' }. */
  evaluation?: SafetyEvalDeps;
};

/** Long enough for any journal entry (journal_entries.body allows 20,000 characters). */
export const MAX_TEXT = 20000;

const json = (status: number, body: unknown, headers: Record<string, string>) =>
  new Response(JSON.stringify(body), { status, headers: { ...headers, 'Content-Type': 'application/json' } });

export async function handleSafetyCheck(req: Request, deps: SafetyCheckDeps, cors: Record<string, string> = {}): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (req.method !== 'POST') return json(405, { error: 'method' }, cors);

  const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  const userId = token ? await deps.userFromToken(token) : null;
  if (!userId) return json(401, { error: 'signed out' }, cors);

  let body: { text?: unknown; action?: unknown };
  try {
    body = await req.json();
  } catch {
    return json(400, { error: 'body' }, cors);
  }
  if (body.action === 'eval') {
    if (!deps.evaluation) return json(404, { error: 'eval' }, cors);
    return handleSafetyEval(req, deps.evaluation, cors);
  }
  if (typeof body.text !== 'string') return json(400, { error: 'text' }, cors);
  const level = await checkSafety(body.text.slice(0, MAX_TEXT), deps.ai);
  return json(200, { level }, cors);
}
