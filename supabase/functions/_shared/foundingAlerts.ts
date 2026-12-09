/**
 * Founding alerts (Barbara, 2026-12-09): an email to the admins when founding members reach 450, and again at 500,
 * so she knows when to update the Day 7 email. Checked by the Stripe webhook after each membership change; each alert
 * is sent once (claim_founding_alert() in the database). Addresses come from the admins' sign-in emails.
 */
import { FOUNDING_LIMIT, PLANS, formatPrice, priceLine } from './plans.ts';
import type { Email } from './gifts.ts';

export type FoundingAlert = { threshold: number; members: number; emails: string[] };

export type AlertStore = {
  /** The next alert due, now claimed so it is sent once; null if none. */
  claim(): Promise<FoundingAlert | null>;
  /** Sending failed: free it so the next membership change tries again. */
  release(threshold: number): Promise<void>;
};

export type AlertDeps = { store: AlertStore; sendEmail: (email: Email) => Promise<void> };

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** The email for one alert (without the address). */
export function foundingAlertEmail(a: FoundingAlert): Omit<Email, 'to'> {
  const founding = formatPrice(PLANS.founding.amountCents);
  const left = Math.max(0, FOUNDING_LIMIT - a.members);
  const full = a.threshold >= FOUNDING_LIMIT;
  const subject = full ? `Scepter: all ${FOUNDING_LIMIT} founding spots are claimed` : `Scepter: ${a.threshold} founding members`;
  const lines = full
    ? [
        `All ${FOUNDING_LIMIT} founding spots are now claimed.`,
        `The founding offer has closed by itself. New moms now see ${priceLine(PLANS.yearly)} or ${priceLine(PLANS.monthly)}, with a note that the founding spots have been claimed.`,
        `Please update the Day 7 email today: change the button text to something like “Join Scepter” and take out the ${founding} founding price. The link app.scepter.mom/join still works and leads to the regular price.`,
      ]
    : [
        `${a.members} of your ${FOUNDING_LIMIT} founding spots are now claimed, so ${left} are left.`,
        `When they’re gone, the founding offer closes by itself and new moms see the regular price.`,
        `Now is a good time to get the Day 7 email ready: a button like “Join Scepter” without the ${founding} founding price. You’ll get one more email when all ${FOUNDING_LIMIT} are claimed.`,
      ];
  const text = `${lines.join('\n\n')}\n\nThis is an automatic note from Scepter. No mom’s details are included.`;
  const html = `<div style="font-family:Georgia,'EB Garamond',serif;font-size:17px;line-height:1.5;color:#1B1320;max-width:520px">
${lines.map((l) => `<p>${esc(l)}</p>`).join('\n')}
<p style="font-family:Arial,sans-serif;font-size:13px;color:#6E6672">This is an automatic note from Scepter. No mom’s details are included.</p>
</div>`;
  return { subject, text, html };
}

/** Send whatever alerts are due (at most both). A failed email frees its alert for the next try, then throws. */
export async function sendFoundingAlerts(deps: AlertDeps): Promise<number> {
  let sent = 0;
  for (let i = 0; i < 2; i++) {
    const a = await deps.store.claim();
    if (!a) break;
    if (!a.emails.length) {
      await deps.store.release(a.threshold); // no admin yet: try again later
      break;
    }
    const mail = foundingAlertEmail(a);
    try {
      for (const to of a.emails) await deps.sendEmail({ ...mail, to });
    } catch (e) {
      await deps.store.release(a.threshold);
      throw e;
    }
    sent++;
  }
  return sent;
}

/** The real store, using a Supabase client with the service role (server only). */
export function supabaseAlertStore(admin: { rpc(fn: string, args?: Record<string, unknown>): PromiseLike<{ data: unknown; error: unknown }> }): AlertStore {
  return {
    async claim() {
      const { data, error } = await admin.rpc('claim_founding_alert');
      if (error) throw error;
      return (data as FoundingAlert | null) ?? null;
    },
    async release(threshold) {
      const { error } = await admin.rpc('release_founding_alert', { p_threshold: threshold });
      if (error) throw error;
    },
  };
}
