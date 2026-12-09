/**
 * Function `email` (Barbara, 2026-12-09). Two requests:
 *
 * { action: "updates", agree?: boolean }  (signed in)
 *   She ticked "Send me prayers and updates by email" at sign-in (agree: true): the date is recorded and she joins the
 *   MailerLite group "Members". Without agree it only refreshes her first name on the list, if she agreed before.
 *   Someone who unsubscribed from our emails is never added back.
 *
 * { action: "feedback", token, answer, contactOk }  (no sign-in: the link in her cancellation email)
 *   Her answer to "What could we have done better?" Saved for the admin page: anonymous unless contactOk
 *   ("It's okay to write back to me"). Like all typed text it gets the safety-only check; the level is returned so
 *   the app can show the support screen (Level 2) or the quiet line (Level 1). The answer is never logged.
 */
import { checkSafety, type SafetyAi } from './safety.ts';
import { sha256Hex } from './cancellation.ts';
import type { MailingList } from './mailerlite.ts';

export const MAX_ANSWER = 2000;
/** The question link works for this long after the email. */
export const FEEDBACK_DAYS = 120;

export type EmailStore = {
  userFromToken(token: string): Promise<{ id: string; email: string | null } | null>;
  /** Record that she agreed (only the first time). */
  agree(userId: string): Promise<void>;
  profile(userId: string): Promise<{ first_name: string | null; email_updates_at: string | null } | null>;
  /** The cancellation her link belongs to. */
  cancellationByToken(hash: string): Promise<{ id: string; created_at: string } | null>;
  saveFeedback(cancellationId: string, answer: string, contactOk: boolean): Promise<void>;
};

export type EmailDeps = { store: EmailStore; list?: MailingList; ai: SafetyAi | null; now?: () => Date };

const json = (status: number, body: unknown, headers: Record<string, string>) =>
  new Response(JSON.stringify(body), { status, headers: { ...headers, 'Content-Type': 'application/json' } });

export async function handleEmail(req: Request, deps: EmailDeps, cors: Record<string, string> = {}): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (req.method !== 'POST') return json(405, { error: 'method' }, cors);
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json(400, { error: 'body' }, cors);
  }

  if (body.action === 'updates') {
    const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') ?? '';
    const user = token ? await deps.store.userFromToken(token) : null;
    if (!user) return json(401, { error: 'signed out' }, cors);
    if (body.agree === true) await deps.store.agree(user.id);
    const p = await deps.store.profile(user.id);
    if (!p?.email_updates_at || !user.email) return json(200, { listed: false }, cors);
    // MailerLite isn't connected yet: her yes is recorded; she's added once it is (her next sign-in or name change).
    if (!deps.list) return json(200, { listed: false, waiting: true }, cors);
    const r = await deps.list.subscribe(user.email, p.first_name);
    return json(200, { listed: r !== 'unsubscribed' }, cors);
  }

  if (body.action === 'feedback') {
    const token = typeof body.token === 'string' ? body.token.trim() : '';
    if (!/^[0-9a-f]{32,128}$/.test(token)) return json(404, { error: 'link' }, cors);
    const c = await deps.store.cancellationByToken(await sha256Hex(token));
    const now = (deps.now ?? (() => new Date()))();
    if (!c || now.getTime() - new Date(c.created_at).getTime() > FEEDBACK_DAYS * 86_400_000) return json(404, { error: 'link' }, cors);
    const answer = typeof body.answer === 'string' ? body.answer.trim() : '';
    if (!answer) return json(400, { error: 'empty' }, cors);
    if (answer.length > MAX_ANSWER) return json(400, { error: 'long' }, cors);
    const level = await checkSafety(answer, deps.ai);
    await deps.store.saveFeedback(c.id, answer, body.contactOk === true);
    return json(200, { ok: true, level }, cors);
  }

  return json(400, { error: 'action' }, cors);
}

type Admin = {
  auth: { getUser(token: string): Promise<{ data: { user: { id: string; email?: string | null } | null }; error: unknown }> };
  from(table: string): any; // eslint-disable-line @typescript-eslint/no-explicit-any
};

/** The real store, using a Supabase client with the service role (server only). */
export function supabaseEmailStore(admin: Admin): EmailStore {
  return {
    async userFromToken(token) {
      const { data, error } = await admin.auth.getUser(token);
      return error || !data.user ? null : { id: data.user.id, email: data.user.email ?? null };
    },
    async agree(userId) {
      const { error } = await admin.from('profiles').update({ email_updates_at: new Date().toISOString() }).eq('id', userId).is('email_updates_at', null);
      if (error) throw error;
    },
    async profile(userId) {
      const { data, error } = await admin.from('profiles').select('first_name, email_updates_at').eq('id', userId).maybeSingle();
      if (error) throw error;
      return data;
    },
    async cancellationByToken(hash) {
      const { data, error } = await admin.from('cancellations').select('id, created_at').eq('token_hash', hash).maybeSingle();
      if (error) throw error;
      return data;
    },
    async saveFeedback(cancellationId, answer, contactOk) {
      const { error } = await admin
        .from('cancel_feedback')
        .upsert({ cancellation_id: cancellationId, answer, contact_ok: contactOk, created_at: new Date().toISOString() }, { onConflict: 'cancellation_id' });
      if (error) throw error;
    },
  };
}
