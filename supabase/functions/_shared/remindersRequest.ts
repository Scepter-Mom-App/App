/**
 * Gentle reminders (Milestone 9; morning + evening, Barbara 2026-12-07). One function, three jobs:
 *   POST { action: "key" }  → { publicKey }   Scepter's public push key, for the app to turn reminders on.
 *   POST { action: "send" } → { sent, removed, failed }   Called every 5 minutes by the database (pg_cron).
 *   POST { action: "test", kind } with her sign-in → { sent }   "Send me a test reminder" in Settings: her phones only.
 * "send" only ever delivers what due_reminders() returns, once per kind per phone per day, so anyone calling it
 * early changes nothing. The key pair is made once and kept in push_keys (server only). Nothing personal is logged.
 */
import { generateVapidKeys, sendPush, type PushTarget, type VapidKeys } from './webpush.ts';
import { reminderPayload, type ReminderKind } from './reminderMessages.ts';
import { sendYearEndings, type YearEndingDeps } from './church.ts';

export type DueReminder = PushTarget & { id: string; kind: ReminderKind; localDate: string };
export type Phone = PushTarget & { id: string };

export type RemindersStore = {
  getKeys(): Promise<VapidKeys | null>;
  /** Saves the pair unless one exists; returns whichever pair is stored. */
  saveKeys(k: VapidKeys): Promise<VapidKeys>;
  due(now: Date): Promise<DueReminder[]>;
  markSent(id: string, kind: ReminderKind, localDate: string): Promise<void>;
  /** Her own phones, for a test reminder. */
  phones(userId: string): Promise<Phone[]>;
  /** Who is signed in with this token, or null. */
  userFromToken(token: string): Promise<string | null>;
  remove(id: string): Promise<void>;
};

export type RemindersDeps = {
  store: RemindersStore;
  appUrl: string;
  subject: string;
  now?: () => Date;
  send?: typeof sendPush;
  /** Church-sponsored years ending in 14 days: one email each, on the same 5-minute job (needs RESEND_API_KEY). */
  yearEndings?: YearEndingDeps;
};

export async function ensureKeys(store: RemindersStore): Promise<VapidKeys> {
  return (await store.getKeys()) ?? (await store.saveKeys(await generateVapidKeys()));
}

const json = (status: number, body: unknown, headers: Record<string, string>) =>
  new Response(JSON.stringify(body), { status, headers: { ...headers, 'Content-Type': 'application/json' } });

export async function sendDue(deps: RemindersDeps): Promise<{ sent: number; removed: number; failed: number }> {
  const send = deps.send ?? sendPush;
  const keys = await ensureKeys(deps.store);
  const due = await deps.store.due((deps.now ?? (() => new Date()))());
  let sent = 0;
  let removed = 0;
  let failed = 0;
  for (const r of due) {
    let status = 0;
    try {
      status = await send(r, reminderPayload(r.kind, r.id, r.localDate, deps.appUrl), keys, deps.subject);
    } catch {
      status = 0; // network trouble: try again on the next run
    }
    if (status >= 200 && status < 300) {
      await deps.store.markSent(r.id, r.kind, r.localDate);
      sent++;
    } else if (status === 404 || status === 410) {
      // The phone turned reminders off, or the app was removed.
      await deps.store.remove(r.id);
      removed++;
    } else {
      // 429 and server errors are tried again in 5 minutes; other refusals would repeat, so not today.
      if (status >= 400 && status < 500 && status !== 429) await deps.store.markSent(r.id, r.kind, r.localDate);
      failed++;
    }
  }
  return { sent, removed, failed };
}

/** One test reminder to each of her phones, right now (not counted as today's reminder). */
export async function sendTest(deps: RemindersDeps, userId: string, kind: ReminderKind): Promise<{ sent: number }> {
  const send = deps.send ?? sendPush;
  const keys = await ensureKeys(deps.store);
  const today = (deps.now ?? (() => new Date()))().toISOString().slice(0, 10);
  let sent = 0;
  for (const p of await deps.store.phones(userId)) {
    try {
      const status = await send(p, reminderPayload(kind, p.id, today, deps.appUrl), keys, deps.subject);
      if (status >= 200 && status < 300) sent++;
      else if (status === 404 || status === 410) await deps.store.remove(p.id);
    } catch {
      /* this phone couldn't be reached */
    }
  }
  return { sent };
}

export async function handleReminders(req: Request, deps: RemindersDeps, cors: Record<string, string> = {}): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (req.method !== 'POST') return json(405, { error: 'method' }, cors);
  let body: { action?: unknown; kind?: unknown };
  try {
    body = await req.json();
  } catch {
    return json(400, { error: 'body' }, cors);
  }
  if (body.action === 'key') return json(200, { publicKey: (await ensureKeys(deps.store)).publicKey }, cors);
  if (body.action === 'send') {
    const result = await sendDue(deps);
    // An email problem never stops a reminder.
    const emailed = deps.yearEndings ? await sendYearEndings(deps.yearEndings).catch(() => 0) : 0;
    return json(200, { ...result, emailed }, cors);
  }
  if (body.action === 'test') {
    const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
    const userId = token ? await deps.store.userFromToken(token) : null;
    if (!userId) return json(401, { error: 'auth' }, cors);
    const kind: ReminderKind = body.kind === 'evening' ? 'evening' : 'morning';
    return json(200, await sendTest(deps, userId, kind), cors);
  }
  return json(400, { error: 'action' }, cors);
}

/** The real store, using a Supabase client with the service role (server only). */
export function supabaseRemindersStore(admin: {
  from(table: string): any; // eslint-disable-line @typescript-eslint/no-explicit-any
  rpc(fn: string, args?: Record<string, unknown>): PromiseLike<{ data: unknown; error: unknown }>;
  auth: { getUser(token: string): PromiseLike<{ data: { user: { id: string } | null }; error: unknown }> };
}): RemindersStore {
  async function getKeys(): Promise<VapidKeys | null> {
    const { data, error } = await admin.from('push_keys').select('public_key, private_jwk').eq('id', 1).maybeSingle();
    if (error) throw error;
    return data ? { publicKey: data.public_key as string, privateJwk: data.private_jwk as JsonWebKey } : null;
  }
  return {
    getKeys,
    async saveKeys(k) {
      const { error } = await admin.from('push_keys').insert({ id: 1, public_key: k.publicKey, private_jwk: k.privateJwk });
      // 23505: another run saved a pair first; use that one.
      if (error && (error as { code?: string }).code !== '23505') throw error;
      const stored = await getKeys();
      if (!stored) throw new Error('push keys missing');
      return stored;
    },
    async due(now) {
      const { data, error } = await admin.rpc('due_reminders', { p_now: now.toISOString() });
      if (error) throw error;
      return ((data as Record<string, string>[] | null) ?? []).map((r) => ({
        id: r.subscription_id,
        endpoint: r.endpoint,
        p256dh: r.p256dh,
        auth: r.auth,
        kind: r.kind === 'evening' ? 'evening' : 'morning',
        localDate: r.local_date,
      }));
    },
    async markSent(id, kind, localDate) {
      const column = kind === 'evening' ? 'last_evening_on' : 'last_sent_on';
      const { error } = await admin.from('push_subscriptions').update({ [column]: localDate }).eq('id', id);
      if (error) throw error;
    },
    async phones(userId) {
      const { data, error } = await admin.rpc('reminder_phones', { p_user: userId });
      if (error) throw error;
      return ((data as Record<string, string>[] | null) ?? []).map((r) => ({ id: r.subscription_id, endpoint: r.endpoint, p256dh: r.p256dh, auth: r.auth }));
    },
    async userFromToken(token) {
      const { data, error } = await admin.auth.getUser(token);
      return error || !data.user ? null : data.user.id;
    },
    async remove(id) {
      const { error } = await admin.from('push_subscriptions').delete().eq('id', id);
      if (error) throw error;
    },
  };
}
