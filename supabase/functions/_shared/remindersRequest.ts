/**
 * Morning reminders (Milestone 9). One function, two jobs:
 *   POST { action: "key" }  → { publicKey }   Scepter's public push key, for the app to turn reminders on.
 *   POST { action: "send" } → { sent, removed, failed }   Called every 5 minutes by the database (pg_cron).
 * "send" only ever delivers what due_reminders() returns, once per phone per day, so anyone calling it
 * early changes nothing. The key pair is made once and kept in push_keys (server only).
 * Names are never logged.
 */
import { generateVapidKeys, sendPush, type PushTarget, type VapidKeys } from './webpush.ts';

export type DueReminder = PushTarget & { id: string; firstName: string | null; localDate: string };

export type RemindersStore = {
  getKeys(): Promise<VapidKeys | null>;
  /** Saves the pair unless one exists; returns whichever pair is stored. */
  saveKeys(k: VapidKeys): Promise<VapidKeys>;
  due(now: Date): Promise<DueReminder[]>;
  markSent(id: string, localDate: string): Promise<void>;
  remove(id: string): Promise<void>;
};

export type RemindersDeps = {
  store: RemindersStore;
  appUrl: string;
  subject: string;
  now?: () => Date;
  send?: typeof sendPush;
};

export function reminderMessage(firstName: string | null, appUrl: string): string {
  const name = firstName?.trim();
  return JSON.stringify({
    title: 'Scepter',
    body: name ? `Your prayer for today is ready, ${name}.` : 'Your prayer for today is ready.',
    url: appUrl,
  });
}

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
      status = await send(r, reminderMessage(r.firstName, deps.appUrl), keys, deps.subject);
    } catch {
      status = 0; // network trouble: try again on the next run
    }
    if (status >= 200 && status < 300) {
      await deps.store.markSent(r.id, r.localDate);
      sent++;
    } else if (status === 404 || status === 410) {
      // The phone turned reminders off, or the app was removed.
      await deps.store.remove(r.id);
      removed++;
    } else {
      // 429 and server errors are tried again in 5 minutes; other refusals would repeat, so not today.
      if (status >= 400 && status < 500 && status !== 429) await deps.store.markSent(r.id, r.localDate);
      failed++;
    }
  }
  return { sent, removed, failed };
}

export async function handleReminders(req: Request, deps: RemindersDeps, cors: Record<string, string> = {}): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (req.method !== 'POST') return json(405, { error: 'method' }, cors);
  let body: { action?: unknown };
  try {
    body = await req.json();
  } catch {
    return json(400, { error: 'body' }, cors);
  }
  if (body.action === 'key') return json(200, { publicKey: (await ensureKeys(deps.store)).publicKey }, cors);
  if (body.action === 'send') return json(200, await sendDue(deps), cors);
  return json(400, { error: 'action' }, cors);
}

/** The real store, using a Supabase client with the service role (server only). */
export function supabaseRemindersStore(admin: {
  from(table: string): any; // eslint-disable-line @typescript-eslint/no-explicit-any
  rpc(fn: string, args?: Record<string, unknown>): PromiseLike<{ data: unknown; error: unknown }>;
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
        firstName: r.first_name ?? null,
        localDate: r.local_date,
      }));
    },
    async markSent(id, localDate) {
      const { error } = await admin.from('push_subscriptions').update({ last_sent_on: localDate }).eq('id', id);
      if (error) throw error;
    },
    async remove(id) {
      const { error } = await admin.from('push_subscriptions').delete().eq('id', id);
      if (error) throw error;
    },
  };
}
