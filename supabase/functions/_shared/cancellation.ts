/**
 * Cancellation flow (Barbara, 2026-12-09; wording and rejoin 2026-12-11). Called by the Stripe webhook after each
 * membership change.
 *
 * She cancels (in the Customer Portal: "cancel at period end", or Stripe ends the membership):
 *   1. one email from the app, right away: when her access ends, that her journal stays saved and becomes read-only,
 *      how to rejoin (/join), and one optional question, "What could we have done better?" (a link that works without
 *      signing in). Signed "With you, Barbara, Founder, Scepter".
 *   2. MailerLite: to "Canceled members", only if she gets our marketing emails (mailerlite.ts checks).
 * She becomes a member or rejoins (renews before the end, or starts a new membership): to "Members", out of
 * "Canceled members" (which stops the win-back emails), if she ticked the email box or already gets our emails.
 *
 * One open cancellation per mom (database), so the same news from Stripe twice sends one email. A failed email throws,
 * so the webhook answers 500 and Stripe tries again. A failed MailerLite step is tried again on her next change.
 */
import type Stripe from 'stripe';
import type { Email } from './gifts.ts';
import type { MailingList } from './mailerlite.ts';
import type { SubscriptionRow } from './billing.ts';

export type Cancellation = {
  id: string;
  user_id: string;
  stripe_subscription_id: string;
  plan: string | null;
  access_until: string | null;
  emailed_at: string | null;
  list_synced_at: string | null;
  rejoined_at: string | null;
  rejoin_synced_at: string | null;
};

/** email_updates: she ticked "Send me prayers and updates by email". */
export type Contact = { email: string | null; first_name: string | null; timezone: string | null; email_updates?: boolean };

export type CancelStore = {
  /** Her open cancellation (not rejoined), if any. */
  open(userId: string): Promise<Cancellation | null>;
  /** Start one. Null if one is already open (or her account is gone). */
  create(c: Pick<Cancellation, 'user_id' | 'stripe_subscription_id' | 'plan' | 'access_until'>): Promise<Cancellation | null>;
  update(id: string, fields: Partial<Pick<Cancellation, 'list_synced_at' | 'rejoin_synced_at'>>): Promise<void>;
  /**
   * Claim her one email, with the hash of its question link, in one step: true for exactly one caller, even when Stripe
   * delivers the same news twice at the same moment (otherwise a second link would replace the first).
   */
  claimEmail(id: string, tokenHash: string, at: string): Promise<boolean>;
  /** The email could not be sent: free it so Stripe's retry sends it. */
  releaseEmail(id: string): Promise<void>;
  /** She is a member again: mark the open one rejoined. */
  closeOpen(userId: string): Promise<void>;
  /** A rejoined cancellation whose MailerLite move hasn't happened yet. */
  unsyncedRejoin(userId: string): Promise<Cancellation | null>;
  contact(userId: string): Promise<Contact>;
};

export type CancelDeps = {
  store: CancelStore;
  /** Resend. Without it no email is sent (the rest still runs). */
  sendEmail?: (email: Email) => Promise<void>;
  /** MailerLite. Without its key nothing is synced. */
  list?: MailingList;
  appUrl: string;
  now?: () => Date;
  newToken?: () => string;
};

export type Moment = 'canceling' | 'ended' | 'live' | 'other';

/** What this subscription change means. */
export function membershipMoment(sub: Pick<Stripe.Subscription, 'status' | 'cancel_at_period_end' | 'cancel_at'>): Moment {
  if (sub.status === 'canceled') return 'ended';
  if (sub.status === 'trialing' || sub.status === 'active' || sub.status === 'past_due') {
    if (sub.cancel_at_period_end || sub.cancel_at) return 'canceling';
    return sub.status === 'past_due' ? 'other' : 'live';
  }
  return 'other';
}

/** When her access ends: the cancel date Stripe has set, else the end of what she has paid for (or her trial). */
export function accessUntil(sub: Pick<Stripe.Subscription, 'status' | 'cancel_at' | 'ended_at'>, row: Pick<SubscriptionRow, 'current_period_end' | 'trial_end'>, now: Date): string {
  const iso = (s: number) => new Date(s * 1000).toISOString();
  if (sub.status === 'canceled') return sub.ended_at ? iso(sub.ended_at) : now.toISOString();
  if (sub.cancel_at) return iso(sub.cancel_at);
  return row.current_period_end ?? row.trial_end ?? now.toISOString();
}

export function randomToken(): string {
  const b = crypto.getRandomValues(new Uint8Array(24));
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
}

export async function sha256Hex(s: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return Array.from(new Uint8Array(d), (x) => x.toString(16).padStart(2, '0')).join('');
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function formatDay(iso: string, timeZone: string | null): string {
  const opts: Intl.DateTimeFormatOptions = { month: 'long', day: 'numeric', year: 'numeric' };
  try {
    return new Intl.DateTimeFormat('en-US', { ...opts, timeZone: timeZone || 'America/Chicago' }).format(new Date(iso));
  } catch {
    return new Intl.DateTimeFormat('en-US', { ...opts, timeZone: 'America/Chicago' }).format(new Date(iso));
  }
}

/** The email she gets (without the address). */
export function cancelEmail(o: {
  firstName: string | null;
  accessUntil: string;
  timezone: string | null;
  plan: string | null;
  appUrl: string;
  token: string;
  now: Date;
}): Omit<Email, 'to'> {
  const over = new Date(o.accessUntil).getTime() <= o.now.getTime() + 60_000;
  const day = formatDay(o.accessUntil, o.timezone);
  const rejoin = `${o.appUrl}join`;
  const rejoinShown = rejoin.replace(/^https?:\/\//, '').replace(/\/$/, '');
  const ask = `${o.appUrl}feedback?c=${o.token}`;
  const hi = o.firstName?.trim() ? `Hi ${o.firstName.trim()},` : 'Hi,';
  const subject = over ? 'Your Scepter membership has ended' : 'Your Scepter membership is canceled';
  const status = over
    ? 'Your membership has ended, and nothing more will be charged.'
    : `Your membership is canceled, and nothing more will be charged. You have full access until ${day}.`;
  const journal = over
    ? 'Your journal stays saved. It is now read-only: you can read it, download it or delete it anytime.'
    : 'Your journal stays saved. After that day it becomes read-only: you can read it, download it or delete it anytime.';
  const come = 'You are welcome back anytime. Rejoin here:';
  const question = 'One question, only if you’d like to answer: what could we have done better?';
  const sign = ['With you,', 'Barbara', 'Founder, Scepter'];

  const text = [hi, '', status, '', journal, '', come, rejoin, '', question, ask, '', ...sign].join('\n');

  const p = (s: string, extra = '') => `<tr><td style="padding:16px 32px 0;font-family:Georgia,'EB Garamond',serif;font-size:18px;line-height:1.5;color:#1B1320;${extra}">${s}</td></tr>`;
  const html = `<!doctype html><html><body style="margin:0;padding:0;background:#F5F4F2;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F5F4F2;"><tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-top:3px solid #66023C;">
<tr><td style="padding:32px 32px 8px;font-family:Georgia,'EB Garamond',serif;font-size:28px;color:#1B1320;">Scepter<span style="color:#66023C;">.</span></td></tr>
${p(esc(hi))}
${p(esc(status))}
${p(esc(journal))}
${p(`${esc(come)} <a href="${esc(rejoin)}" style="color:#66023C;">${esc(rejoinShown)}</a>`)}
<tr><td style="padding:24px 32px 0;"><div style="border-top:1px solid #D8D3D6;border-bottom:1px solid #D8D3D6;padding:20px 0;">
  <div style="font-family:Georgia,'EB Garamond',serif;font-size:20px;line-height:1.4;color:#1B1320;">What could we have done better?</div>
  <div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.5;color:#6E6672;padding-top:6px;">One question, only if you’d like to answer.</div>
  <div style="padding-top:14px;"><a href="${esc(ask)}" style="display:inline-block;background:#1B1320;color:#ffffff;font-family:Arial,Helvetica,sans-serif;font-size:15px;text-decoration:none;padding:13px 22px;">Answer one question</a></div>
</div></td></tr>
${p(sign.map(esc).join('<br>'), 'padding-bottom:32px;')}
</table></td></tr></table></body></html>`;
  return { subject, text, html };
}

const log = (what: string, e: unknown) => console.error(`${what}:`, String((e as Error)?.message ?? e).slice(0, 200));

/** After the webhook has saved her membership. */
export async function afterMembershipChange(
  deps: CancelDeps,
  c: {
    sub: Pick<Stripe.Subscription, 'id' | 'status' | 'cancel_at_period_end' | 'cancel_at' | 'ended_at'>;
    row: SubscriptionRow;
    existing: SubscriptionRow | null;
    fromCheckout: boolean;
  },
): Promise<void> {
  const now = (deps.now ?? (() => new Date()))();
  const stamp = now.toISOString();
  const { sub, row, existing } = c;
  const userId = row.user_id;
  const moment = membershipMoment(sub);

  if (moment === 'canceling' || moment === 'ended') {
    // An older membership ending after she has started a new one is not news.
    if (existing?.stripe_subscription_id && existing.stripe_subscription_id !== sub.id) return;
    let open = await deps.store.open(userId);
    if (!open) {
      open =
        (await deps.store.create({ user_id: userId, stripe_subscription_id: sub.id, plan: row.plan, access_until: accessUntil(sub, row, now) })) ??
        (await deps.store.open(userId));
    }
    if (!open) return; // her account is gone
    if ((open.list_synced_at || !deps.list) && (open.emailed_at || !deps.sendEmail)) return;
    const who = await deps.store.contact(userId);
    if (!who.email) return;
    if (deps.list && !open.list_synced_at) {
      try {
        await deps.list.toCanceled(who.email);
        await deps.store.update(open.id, { list_synced_at: stamp });
      } catch (e) {
        log('MailerLite (canceled) not updated', e);
      }
    }
    if (deps.sendEmail && !open.emailed_at) {
      const token = (deps.newToken ?? randomToken)();
      if (!(await deps.store.claimEmail(open.id, await sha256Hex(token), stamp))) return; // another delivery sent it
      const mail = cancelEmail({
        firstName: who.first_name,
        accessUntil: open.access_until ?? stamp,
        timezone: who.timezone,
        plan: open.plan,
        appUrl: deps.appUrl,
        token,
        now,
      });
      try {
        await deps.sendEmail({ ...mail, to: who.email });
      } catch (e) {
        await deps.store.releaseEmail(open.id);
        throw e; // the webhook answers 500 and Stripe tries again
      }
    }
    return;
  }

  if (moment === 'live') {
    await deps.store.closeOpen(userId);
    if (!deps.list) return;
    const back = await deps.store.unsyncedRejoin(userId);
    // A new membership from checkout also joins "Members" (if she gets our emails).
    if (!back && !c.fromCheckout) return;
    const who = await deps.store.contact(userId);
    if (!who.email) return;
    try {
      // She ticked the box: make sure she is on the list (never re-adds anyone who unsubscribed).
      if (who.email_updates) await deps.list.subscribe(who.email, who.first_name);
      await deps.list.toMembers(who.email);
      if (back) await deps.store.update(back.id, { rejoin_synced_at: stamp });
    } catch (e) {
      log('MailerLite (members) not updated', e);
    }
  }
}

type Admin = {
  from(table: string): any; // eslint-disable-line @typescript-eslint/no-explicit-any
  rpc(fn: string, args?: Record<string, unknown>): PromiseLike<{ data: unknown; error: unknown }>;
};

const COLS = 'id, user_id, stripe_subscription_id, plan, access_until, emailed_at, list_synced_at, rejoined_at, rejoin_synced_at';

/** The real store, using a Supabase client with the service role (server only). */
export function supabaseCancelStore(admin: Admin): CancelStore {
  return {
    async open(userId) {
      const { data, error } = await admin.from('cancellations').select(COLS).eq('user_id', userId).is('rejoined_at', null).maybeSingle();
      if (error) throw error;
      return data as Cancellation | null;
    },
    async create(c) {
      const { data, error } = await admin.from('cancellations').insert(c).select(COLS).single();
      // 23505: one is already open (another delivery). 23503: her account was deleted.
      if (error && ['23505', '23503'].includes((error as { code?: string }).code ?? '')) return null;
      if (error) throw error;
      return data as Cancellation;
    },
    async update(id, fields) {
      const { error } = await admin.from('cancellations').update(fields).eq('id', id);
      if (error) throw error;
    },
    async claimEmail(id, tokenHash, at) {
      const { data, error } = await admin
        .from('cancellations')
        .update({ token_hash: tokenHash, emailed_at: at })
        .eq('id', id)
        .is('emailed_at', null)
        .select('id');
      if (error) throw error;
      return Array.isArray(data) && data.length > 0;
    },
    async releaseEmail(id) {
      const { error } = await admin.from('cancellations').update({ emailed_at: null }).eq('id', id);
      if (error) throw error;
    },
    async closeOpen(userId) {
      const { error } = await admin.from('cancellations').update({ rejoined_at: new Date().toISOString() }).eq('user_id', userId).is('rejoined_at', null);
      if (error) throw error;
    },
    async unsyncedRejoin(userId) {
      const { data, error } = await admin
        .from('cancellations')
        .select(COLS)
        .eq('user_id', userId)
        .not('rejoined_at', 'is', null)
        .is('rejoin_synced_at', null)
        .order('rejoined_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data as Cancellation | null;
    },
    async contact(userId) {
      const { data, error } = await admin.rpc('cancel_contact', { p_user: userId });
      if (error) throw error;
      const d = (data ?? {}) as Partial<Contact>;
      return { email: d.email ?? null, first_name: d.first_name ?? null, timezone: d.timezone ?? null, email_updates: d.email_updates === true };
    },
  };
}
