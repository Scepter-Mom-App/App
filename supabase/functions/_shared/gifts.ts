/**
 * Gift a membership (Milestone 6). Anyone can buy one year of Scepter for a mom, without an account.
 *
 * 1. The buyer writes an optional name and message, and pays once on Stripe Checkout ($39, plans.ts).
 * 2. Stripe sends her back to /gift/thanks, which asks for the gift card ("card"): we check with Stripe
 *    that it is paid, make the code (once per payment) and show it, ready to print or share.
 * 3. Stripe's webhook also makes the code (same one) and emails it to the buyer, so she has it even if
 *    she closed the page.
 * The mom enters the code in the app (redeem_code in the database) for one free year, no card.
 * No Deno APIs here, so it can be tested.
 */
import type Stripe from 'stripe';
import { GIFT, formatPrice } from './plans.ts';

export const NAME_MAX = 60;
export const MESSAGE_MAX = 300;
export const FROM = 'Scepter <no-reply@scepter.mom>';
export const REPLY_TO = 'scepter.mom.app@gmail.com';

export type Gift = { code: string; recipientName: string | null; message: string | null };

export type GiftStore = {
  /** create_gift_code(): the same payment always gives the same code. */
  createGiftCode(sessionId: string, recipientName: string | null, message: string | null): Promise<string>;
  /** Was the gift email already sent for this payment? */
  emailedAt(sessionId: string): Promise<string | null>;
  markEmailed(sessionId: string): Promise<void>;
};

export type Email = { to: string; subject: string; html: string; text: string };

export type GiftDeps = { store: GiftStore; sendEmail: (email: Email) => Promise<void>; appUrl: string };

type StripeLike = {
  checkout: {
    sessions: {
      create(params: Stripe.Checkout.SessionCreateParams): Promise<{ url: string | null }>;
      retrieve(id: string): Promise<Stripe.Checkout.Session>;
    };
  };
};

const json = (status: number, body: unknown, headers: Record<string, string>) =>
  new Response(JSON.stringify(body), { status, headers: { ...headers, 'Content-Type': 'application/json' } });

/** Plain, single-spaced text; nothing invisible; cut to length. */
export function cleanText(x: unknown, max: number, multiline = false): string | null {
  if (typeof x !== 'string') return null;
  // eslint-disable-next-line no-control-regex
  let s = x.replace(/[\u0000-\u0008\u000B-\u001F\u007F\u200B-\u200F\u2028-\u202E\u2060-\u206F\uFEFF]/g, '');
  s = multiline ? s.replace(/\r\n?/g, '\n').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n') : s.replace(/\s+/g, ' ');
  s = s.trim().slice(0, max).trim();
  return s || null;
}

export function isGiftSession(s: Pick<Stripe.Checkout.Session, 'mode' | 'metadata'>): boolean {
  return s.mode === 'payment' && s.metadata?.kind === 'gift';
}

/** One-time payment for a gift year. The name and message ride along in metadata (never logged). */
export function giftCheckoutParams(opts: { recipientName: string | null; message: string | null; appUrl: string }): Stripe.Checkout.SessionCreateParams {
  return {
    mode: 'payment',
    submit_type: 'pay',
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: 'usd',
          unit_amount: GIFT.amountCents,
          product_data: { name: GIFT.name, description: 'One year of Scepter for a mom you love. Sent as a code; no card needed to redeem.' },
        },
      },
    ],
    metadata: { kind: 'gift', recipient_name: opts.recipientName ?? '', message: opts.message ?? '' },
    allow_promotion_codes: false,
    success_url: `${opts.appUrl}gift/thanks?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${opts.appUrl}gift?checkout=cancelled`,
  };
}

/** Make the code for a paid gift (and, from the webhook, email it to the buyer once). Unpaid: null. */
export async function fulfilGift(
  s: Pick<Stripe.Checkout.Session, 'id' | 'payment_status' | 'metadata' | 'customer_details'>,
  deps: GiftDeps,
  opts: { email: boolean },
): Promise<Gift | null> {
  if (s.payment_status !== 'paid') return null;
  const recipientName = cleanText(s.metadata?.recipient_name, NAME_MAX);
  const message = cleanText(s.metadata?.message, MESSAGE_MAX, true);
  const code = await deps.store.createGiftCode(s.id, recipientName, message);
  const to = s.customer_details?.email;
  if (opts.email && to && !(await deps.store.emailedAt(s.id))) {
    await deps.sendEmail({ to, ...giftEmail({ code, recipientName, message, appUrl: deps.appUrl }) });
    await deps.store.markEmailed(s.id);
  }
  return { code, recipientName, message };
}

/**
 * POST { action: "checkout", recipientName?, message? } → { url }  (no account needed)
 * POST { action: "card", sessionId } → { code, recipientName, message } once Stripe says it is paid.
 */
export async function handleGift(req: Request, deps: { stripe: StripeLike; gifts: GiftDeps }, cors: Record<string, string> = {}): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (req.method !== 'POST') return json(405, { error: 'method' }, cors);
  let body: { action?: unknown; recipientName?: unknown; message?: unknown; sessionId?: unknown };
  try {
    body = await req.json();
  } catch {
    return json(400, { error: 'body' }, cors);
  }

  if (body.action === 'checkout') {
    const session = await deps.stripe.checkout.sessions.create(
      giftCheckoutParams({
        recipientName: cleanText(body.recipientName, NAME_MAX),
        message: cleanText(body.message, MESSAGE_MAX, true),
        appUrl: deps.gifts.appUrl,
      }),
    );
    return json(200, { url: session.url }, cors);
  }

  if (body.action === 'card') {
    const id = typeof body.sessionId === 'string' && /^cs_[A-Za-z0-9_]{8,250}$/.test(body.sessionId) ? body.sessionId : null;
    if (!id) return json(400, { error: 'session' }, cors);
    let s: Stripe.Checkout.Session;
    try {
      s = await deps.stripe.checkout.sessions.retrieve(id);
    } catch {
      return json(404, { error: 'not found' }, cors);
    }
    if (!isGiftSession(s)) return json(404, { error: 'not found' }, cors);
    const gift = await fulfilGift(s, deps.gifts, { email: false });
    if (!gift) return json(202, { pending: true }, cors); // not paid (yet)
    return json(200, gift, cors);
  }

  return json(400, { error: 'action' }, cors);
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function redeemLink(appUrl: string, code: string): string {
  return `${appUrl}redeem?code=${encodeURIComponent(code)}`;
}

/** The email the buyer receives: the code, how to give it, and a link to the printable card. */
export function giftEmail(g: Gift & { appUrl: string }): { subject: string; html: string; text: string } {
  const link = redeemLink(g.appUrl, g.code);
  const forWhom = g.recipientName ? ` for ${g.recipientName}` : '';
  const subject = `Your Scepter gift${forWhom}`;
  const text = [
    `Thank you for giving a year of Scepter${forWhom}.`,
    '',
    `Gift code: ${g.code}`,
    '',
    ...(g.message ? ['Your message:', g.message, ''] : []),
    'How she uses it:',
    `1. Open ${link}`,
    '2. Sign in with her email address.',
    '3. Her code is filled in. One tap, and her year begins. No card needed.',
    '',
    'You can forward this email to her, or copy the code into a card of your own.',
    '',
    `Paid once: ${formatPrice(GIFT.amountCents)}. It never renews.`,
    '',
    'Come boldly. (Hebrews 4:16)',
    'Scepter',
  ].join('\n');

  const html = `<!doctype html><html><body style="margin:0;padding:0;background:#F5F4F2;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F5F4F2;"><tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-top:3px solid #66023C;">
<tr><td style="padding:32px 32px 8px;font-family:Georgia,'EB Garamond',serif;font-size:28px;color:#1B1320;">Scepter<span style="color:#66023C;">.</span></td></tr>
<tr><td style="padding:8px 32px 0;font-family:Georgia,'EB Garamond',serif;font-size:22px;line-height:1.35;color:#1B1320;">Thank you for giving a year of Scepter${esc(forWhom)}.</td></tr>
<tr><td style="padding:24px 32px 0;">
  <div style="border-top:1px solid #D8D3D6;border-bottom:1px solid #D8D3D6;padding:20px 0;text-align:center;">
    <div style="font-family:Arial,Helvetica,sans-serif;font-size:12px;letter-spacing:0.12em;text-transform:uppercase;color:#6E6672;">Gift code</div>
    <div style="font-family:'Courier New',monospace;font-size:28px;letter-spacing:0.08em;color:#66023C;padding-top:8px;">${esc(g.code)}</div>
  </div>
</td></tr>
${g.message ? `<tr><td style="padding:20px 32px 0;font-family:Georgia,'EB Garamond',serif;font-size:18px;line-height:1.5;color:#1B1320;font-style:italic;white-space:pre-line;">${esc(g.message)}</td></tr>` : ''}
<tr><td style="padding:24px 32px 0;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#1B1320;">
  <strong>How she uses it</strong><br>
  1. Open <a href="${esc(link)}" style="color:#66023C;">this link</a>.<br>
  2. Sign in with her email address.<br>
  3. Her code is filled in. One tap, and her year begins. No card needed.
</td></tr>
<tr><td style="padding:24px 32px 0;">
  <a href="${esc(link)}" style="display:inline-block;background:#66023C;color:#ffffff;font-family:Arial,Helvetica,sans-serif;font-size:15px;text-decoration:none;padding:12px 22px;">Open the gift</a>
</td></tr>
<tr><td style="padding:24px 32px 32px;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:1.6;color:#6E6672;">
  You can forward this email to her, or copy the code into a card of your own. Paid once: ${formatPrice(GIFT.amountCents)}. It never renews.<br><br>
  <span style="font-family:Georgia,'EB Garamond',serif;font-size:15px;color:#1B1320;font-style:italic;">Come boldly.</span> Hebrews 4:16
</td></tr>
</table></td></tr></table></body></html>`;
  return { subject, html, text };
}

/** Sends through Resend (free plan). The key lives only in Supabase secrets (RESEND_API_KEY). */
export function resendSender(apiKey: string, fetchFn: typeof fetch = fetch): (email: Email) => Promise<void> {
  return async (email) => {
    const res = await fetchFn('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: FROM, reply_to: REPLY_TO, to: [email.to], subject: email.subject, html: email.html, text: email.text }),
    });
    // Throwing makes the webhook answer 500, so Stripe tries again later.
    if (!res.ok) throw new Error(`email not sent (${res.status})`);
  };
}

/** The real store, using a Supabase client with the service role (server only). */
export function supabaseGiftStore(admin: {
  from(table: string): any; // eslint-disable-line @typescript-eslint/no-explicit-any
  rpc(fn: string, args?: Record<string, unknown>): PromiseLike<{ data: unknown; error: unknown }>;
}): GiftStore {
  return {
    async createGiftCode(sessionId, recipientName, message) {
      const { data, error } = await admin.rpc('create_gift_code', { p_session: sessionId, p_recipient: recipientName, p_message: message });
      if (error) throw error;
      return String(data);
    },
    async emailedAt(sessionId) {
      const { data, error } = await admin.from('membership_codes').select('emailed_at').eq('stripe_session_id', sessionId).maybeSingle();
      if (error) throw error;
      return (data?.emailed_at as string | null) ?? null;
    },
    async markEmailed(sessionId) {
      const { error } = await admin.from('membership_codes').update({ emailed_at: new Date().toISOString() }).eq('stripe_session_id', sessionId);
      if (error) throw error;
    },
  };
}
