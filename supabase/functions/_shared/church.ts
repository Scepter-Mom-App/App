/**
 * Church sponsorship (Barbara, 2026-12-13). A church buys one-year memberships for the single moms in its care.
 *
 * 1. scepter.mom/churches: church name, contact name, contact email, how many (CHURCH.min–max, plans.ts). Stripe
 *    Checkout, one payment, quantity = memberships. Stripe sends the receipt to the contact.
 * 2. Stripe's webhook (billing.ts) calls fulfilChurch: one church code per membership, grouped as a batch under the
 *    church's name (church_batch_for_session in the database, the same codes Barbara makes by hand), usable for 12
 *    months; then one email to the contact with the codes, a link to the printable cards, a private report link
 *    (counts only), and a short announcement for moms.
 * 3. Moms redeem on the existing /redeem screen: one free year, no card.
 * 4. 14 days before a church year ends: one email to the mom (only if she said yes to email updates) inviting her
 *    to continue at the regular price. Nothing is charged unless she chooses a membership.
 *
 * Every page and email says plainly that this is a purchase from Scepter, not a tax-deductible donation.
 * No Deno APIs here, so it can be tested.
 */
import type Stripe from 'stripe';
import { CHURCH, PLANS, formatPrice } from './plans.ts';
import { cleanText } from './text.ts';
import { formatDay } from './cancellation.ts';
import type { Email } from './gifts.ts';

export const CHURCH_NAME_MAX = 120;
export const CONTACT_NAME_MAX = 80;
export const NOT_A_DONATION = 'This is a purchase from Scepter, a company. It is not a tax-deductible donation.';

export type ChurchBatch = {
  churchName: string;
  expiresOn: string; // YYYY-MM-DD
  codes: string[];
  /** Only until the email has been sent. */
  cardsToken: string | null;
  reportToken: string | null;
};

export type ChurchStore = {
  batchForSession(o: { sessionId: string; church: string; contactName: string; contactEmail: string; quantity: number; paidCents: number }): Promise<ChurchBatch>;
  markEmailed(sessionId: string): Promise<void>;
};

export type ChurchDeps = { store: ChurchStore; sendEmail: (email: Email) => Promise<void>; appUrl: string };

type StripeLike = { checkout: { sessions: { create(params: Stripe.Checkout.SessionCreateParams): Promise<{ url: string | null }> } } };

const json = (status: number, body: unknown, headers: Record<string, string>) =>
  new Response(JSON.stringify(body), { status, headers: { ...headers, 'Content-Type': 'application/json' } });

export function isChurchSession(s: Pick<Stripe.Checkout.Session, 'mode' | 'metadata'>): boolean {
  return s.mode === 'payment' && s.metadata?.kind === 'church';
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export type ChurchOrder = { church: string; contactName: string; contactEmail: string; quantity: number };

/** The form, checked. null if anything is missing or out of range. */
export function readOrder(body: Record<string, unknown>): ChurchOrder | null {
  const church = cleanText(body.church, CHURCH_NAME_MAX);
  const contactName = cleanText(body.contactName, CONTACT_NAME_MAX);
  const contactEmail = typeof body.contactEmail === 'string' ? body.contactEmail.trim().slice(0, 254) : '';
  const quantity = typeof body.quantity === 'number' ? body.quantity : Number(body.quantity);
  if (!church || church.length < 2 || !contactName || !EMAIL_RE.test(contactEmail)) return null;
  if (!Number.isInteger(quantity) || quantity < CHURCH.min || quantity > CHURCH.max) return null;
  return { church, contactName, contactEmail, quantity };
}

/** One payment for N one-year memberships. Stripe emails the receipt to the contact. */
export function churchCheckoutParams(o: ChurchOrder & { siteUrl: string }): Stripe.Checkout.SessionCreateParams {
  const each = 'one-year Scepter membership' + (o.quantity === 1 ? '' : 's');
  return {
    mode: 'payment',
    submit_type: 'pay',
    customer_email: o.contactEmail,
    line_items: [
      {
        quantity: o.quantity,
        price_data: {
          currency: 'usd',
          unit_amount: CHURCH.amountCents,
          product_data: {
            name: CHURCH.name,
            description: `One year of Scepter for a mom in your church, sent as a gift code. ${NOT_A_DONATION}`,
          },
        },
      },
    ],
    payment_intent_data: {
      receipt_email: o.contactEmail,
      // Shown on Stripe's receipt.
      description: `${o.church}: ${o.quantity} ${each}. ${NOT_A_DONATION}`,
    },
    custom_text: { submit: { message: NOT_A_DONATION } },
    metadata: { kind: 'church', church_name: o.church, contact_name: o.contactName, contact_email: o.contactEmail, quantity: String(o.quantity) },
    allow_promotion_codes: false,
    success_url: `${o.siteUrl}churches/?thanks=1`,
    cancel_url: `${o.siteUrl}churches/`,
  };
}

export function cardsLink(appUrl: string, token: string): string {
  return `${appUrl}church/cards#t=${token}`;
}

export function reportLink(appUrl: string, token: string): string {
  return `${appUrl}church/report#t=${token}`;
}

/** "app.scepter.mom/redeem": where a mom enters her code (the existing redeem screen). */
export function redeemSite(appUrl: string): string {
  return `${appUrl}redeem`.replace(/^https?:\/\//, '');
}

/** The announcement a church can read or print for moms (Barbara's brief: short). */
export function announcement(o: { church: string; contactName: string; appUrl: string }): string {
  return [
    `${o.church} is giving single moms a free year of Scepter, a prayer app made for single mothers: a prayer each morning for what you're carrying, a private journal, and a quiet prayer read aloud at night.`,
    `If you'd like one, ask ${o.contactName} for a code. Then open ${redeemSite(o.appUrl)}, sign in with your email and enter the code. No card needed, and no one at church will see what you write or pray.`,
  ].join(' ');
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const dayOf = (ymd: string) => formatDay(`${ymd}T12:00:00Z`, 'UTC');

/** The email the church's contact receives after paying. */
export function churchEmail(o: {
  church: string;
  contactName: string;
  codes: string[];
  expiresOn: string;
  paidCents: number;
  cardsUrl: string;
  reportUrl: string;
  appUrl: string;
}): { subject: string; html: string; text: string } {
  const n = o.codes.length;
  const memberships = `${n} ${n === 1 ? 'membership' : 'memberships'}`;
  const until = dayOf(o.expiresOn);
  const site = redeemSite(o.appUrl);
  const note = announcement(o);
  const subject = `Your Scepter codes for ${o.church}`;
  const text = [
    `Thank you, ${o.contactName}.`,
    '',
    `${o.church} is giving ${n} ${n === 1 ? 'mom' : 'moms'} a year of Scepter. Here are your codes, one for each mom:`,
    '',
    ...o.codes,
    '',
    `Printable gift cards (one code per card): ${o.cardsUrl}`,
    `How many codes have been used: ${o.reportUrl}`,
    'That page shows only how many codes are used and how many remain. It never shows who used them.',
    'Please keep both links to yourself.',
    '',
    'How a mom uses her code:',
    `1. On her phone, open ${site}`,
    '2. Sign in with her email.',
    '3. Enter the code. Her year begins. No card needed.',
    '',
    `Codes can be used until ${until}. Each gives one mom one free year.`,
    '',
    'A short announcement you can share:',
    note,
    '',
    `Paid once: ${formatPrice(o.paidCents)} for ${memberships}. Stripe sends your receipt separately.`,
    NOT_A_DONATION,
    '',
    'Questions? Just reply to this email.',
    '',
    'Come boldly. (Hebrews 4:16)',
    'Scepter',
  ].join('\n');

  const codeRows = o.codes
    .map((c) => `<tr><td style="padding:6px 0;border-bottom:1px solid #D8D3D6;font-family:'Courier New',monospace;font-size:17px;letter-spacing:0.06em;color:#66023C;">${esc(c)}</td></tr>`)
    .join('');
  const p = (s: string, extra = '') => `<tr><td style="padding:16px 32px 0;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#1B1320;${extra}">${s}</td></tr>`;
  const button = (href: string, label: string, primary: boolean) =>
    `<a href="${esc(href)}" style="display:inline-block;margin:0 8px 8px 0;${primary ? 'background:#66023C;color:#ffffff;' : 'background:#ffffff;color:#66023C;border:1px solid #66023C;'}font-family:Arial,Helvetica,sans-serif;font-size:15px;text-decoration:none;padding:12px 20px;">${label}</a>`;

  const html = `<!doctype html><html><body style="margin:0;padding:0;background:#F5F4F2;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F5F4F2;"><tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-top:3px solid #66023C;">
<tr><td style="padding:32px 32px 8px;font-family:Georgia,'EB Garamond',serif;font-size:28px;color:#1B1320;">Scepter<span style="color:#66023C;">.</span></td></tr>
<tr><td style="padding:8px 32px 0;font-family:Georgia,'EB Garamond',serif;font-size:22px;line-height:1.35;color:#1B1320;">Thank you, ${esc(o.contactName)}.</td></tr>
${p(`${esc(o.church)} is giving ${n} ${n === 1 ? 'mom' : 'moms'} a year of Scepter. Here are your codes, one for each mom.`)}
<tr><td style="padding:20px 32px 0;">
  <div style="font-family:Arial,Helvetica,sans-serif;font-size:12px;letter-spacing:0.12em;text-transform:uppercase;color:#6E6672;padding-bottom:6px;border-bottom:1px solid #D8D3D6;">Gift codes</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${codeRows}</table>
</td></tr>
<tr><td style="padding:24px 32px 0;">${button(o.cardsUrl, 'Print the gift cards', true)}${button(o.reportUrl, 'See how many are used', false)}</td></tr>
${p('The second link shows only how many codes are used and how many remain. It never shows who used them. Please keep both links to yourself.', 'font-size:13px;color:#6E6672;')}
${p(`<strong>How a mom uses her code</strong><br>1. On her phone, open <a href="${esc(o.appUrl)}redeem" style="color:#66023C;">${esc(site)}</a><br>2. Sign in with her email.<br>3. Enter the code. Her year begins. No card needed.`)}
${p(`Codes can be used until ${esc(until)}. Each gives one mom one free year.`)}
<tr><td style="padding:24px 32px 0;">
  <div style="border-left:2px solid #A88550;padding:4px 0 4px 16px;">
    <div style="font-family:Arial,Helvetica,sans-serif;font-size:12px;letter-spacing:0.12em;text-transform:uppercase;color:#6E6672;padding-bottom:6px;">A short announcement you can share</div>
    <div style="font-family:Georgia,'EB Garamond',serif;font-size:17px;line-height:1.5;color:#1B1320;">${esc(note)}</div>
  </div>
</td></tr>
<tr><td style="padding:24px 32px 32px;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:1.6;color:#6E6672;">
  Paid once: ${formatPrice(o.paidCents)} for ${memberships}. Stripe sends your receipt separately. ${esc(NOT_A_DONATION)}<br><br>
  Questions? Just reply to this email.<br><br>
  <span style="font-family:Georgia,'EB Garamond',serif;font-size:15px;color:#1B1320;font-style:italic;">Come boldly.</span> Hebrews 4:16
</td></tr>
</table></td></tr></table></body></html>`;
  return { subject, html, text };
}

/** After a church's payment (from the webhook): make the codes once and email the contact once. Unpaid: null. */
export async function fulfilChurch(
  s: Pick<Stripe.Checkout.Session, 'id' | 'payment_status' | 'metadata' | 'amount_total' | 'customer_details'>,
  deps: ChurchDeps,
): Promise<ChurchBatch | null> {
  if (s.payment_status !== 'paid') return null;
  const order = readOrder({
    church: s.metadata?.church_name,
    contactName: s.metadata?.contact_name,
    contactEmail: s.metadata?.contact_email || s.customer_details?.email || '',
    quantity: Number(s.metadata?.quantity),
  });
  if (!order) throw new Error('church order incomplete');
  const paidCents = s.amount_total ?? order.quantity * CHURCH.amountCents;
  const batch = await deps.store.batchForSession({ sessionId: s.id, ...order, paidCents });
  if (batch.cardsToken && batch.reportToken) {
    await deps.sendEmail({
      to: order.contactEmail,
      ...churchEmail({
        church: batch.churchName,
        contactName: order.contactName,
        codes: batch.codes,
        expiresOn: batch.expiresOn,
        paidCents,
        cardsUrl: cardsLink(deps.appUrl, batch.cardsToken),
        reportUrl: reportLink(deps.appUrl, batch.reportToken),
        appUrl: deps.appUrl,
      }),
    });
    await deps.store.markEmailed(s.id);
  }
  return batch;
}

/**
 * POST { action: "price" } → { amountCents, min, max }   (the page shows the total live from these)
 * POST { action: "checkout", church, contactName, contactEmail, quantity } → { url }   (no account needed)
 */
export async function handleChurch(req: Request, deps: { stripe: StripeLike; siteUrl: string }, cors: Record<string, string> = {}): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (req.method !== 'POST') return json(405, { error: 'method' }, cors);
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json(400, { error: 'body' }, cors);
  }
  if (body.action === 'price') return json(200, { amountCents: CHURCH.amountCents, min: CHURCH.min, max: CHURCH.max }, cors);
  if (body.action === 'checkout') {
    const order = readOrder(body);
    if (!order) return json(400, { error: 'form' }, cors);
    const session = await deps.stripe.checkout.sessions.create(churchCheckoutParams({ ...order, siteUrl: deps.siteUrl }));
    return json(200, { url: session.url }, cors);
  }
  return json(400, { error: 'action' }, cors);
}

/** The real store (service role, server only). */
export function supabaseChurchStore(admin: { rpc(fn: string, args?: Record<string, unknown>): PromiseLike<{ data: unknown; error: unknown }> }): ChurchStore {
  return {
    async batchForSession(o) {
      const { data, error } = await admin.rpc('church_batch_for_session', {
        p_session: o.sessionId,
        p_church: o.church,
        p_contact_name: o.contactName,
        p_contact_email: o.contactEmail,
        p_quantity: o.quantity,
        p_paid_cents: o.paidCents,
      });
      if (error) throw error;
      const row = (Array.isArray(data) ? data[0] : data) as {
        church_name: string;
        expires_on: string;
        codes: string[];
        cards_token: string | null;
        report_token: string | null;
      };
      return { churchName: row.church_name, expiresOn: row.expires_on, codes: row.codes ?? [], cardsToken: row.cards_token, reportToken: row.report_token };
    },
    async markEmailed(sessionId) {
      const { error } = await admin.rpc('mark_church_emailed', { p_session: sessionId });
      if (error) throw error;
    },
  };
}

// ---------- 14 days before a church-sponsored year ends ----------

export type YearEnding = { user_id: string; email: string; first_name: string | null; timezone: string | null; church_name: string | null; ends_at: string };

export type YearEndingDeps = {
  /** church_years_ending(): only moms who said yes to email updates and aren't paying members. */
  due(): Promise<YearEnding[]>;
  markEmailed(userId: string): Promise<void>;
  sendEmail: (email: Email) => Promise<void>;
  appUrl: string;
};

/** The mom's email. Regular prices from plans.ts; never the founding price. Nothing renews or is charged. */
export function yearEndingEmail(o: { firstName: string | null; churchName: string | null; endsAt: string; timezone: string | null; appUrl: string }): {
  subject: string;
  html: string;
  text: string;
} {
  const day = formatDay(o.endsAt, o.timezone);
  const hi = o.firstName?.trim() ? `Hi ${o.firstName.trim()},` : 'Hi,';
  const from = o.churchName?.trim() ? ` from ${o.churchName.trim()}` : '';
  const yearly = `${formatPrice(PLANS.yearly.amountCents)} a year`;
  const monthly = `${formatPrice(PLANS.monthly.amountCents)} a month`;
  const link = `${o.appUrl}membership`;
  const subject = `Your year of Scepter ends on ${day}`;
  const lines = [
    hi,
    `Your year of Scepter${from} ends on ${day}. We hope it has been a gift to you.`,
    `If you'd like to keep going, you can continue at ${yearly} or ${monthly}. Nothing will be charged unless you choose a membership.`,
    'Either way, your journal stays saved for you to read.',
  ];
  const text = [...lines.flatMap((l) => [l, '']), `Continue: ${link}`, '', 'With you,', 'Barbara', 'Founder, Scepter'].join('\n');
  const html = `<!doctype html><html><body style="margin:0;padding:0;background:#F5F4F2;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F5F4F2;"><tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-top:3px solid #66023C;">
<tr><td style="padding:32px 32px 8px;font-family:Georgia,'EB Garamond',serif;font-size:28px;color:#1B1320;">Scepter<span style="color:#66023C;">.</span></td></tr>
${lines.map((l) => `<tr><td style="padding:16px 32px 0;font-family:Georgia,'EB Garamond',serif;font-size:18px;line-height:1.5;color:#1B1320;">${esc(l)}</td></tr>`).join('\n')}
<tr><td style="padding:24px 32px 0;"><a href="${esc(link)}" style="display:inline-block;background:#66023C;color:#ffffff;font-family:Arial,Helvetica,sans-serif;font-size:15px;text-decoration:none;padding:12px 22px;">Continue my membership</a></td></tr>
<tr><td style="padding:24px 32px 32px;font-family:Georgia,'EB Garamond',serif;font-size:18px;line-height:1.5;color:#1B1320;">With you,<br>Barbara<br><span style="font-family:Arial,Helvetica,sans-serif;font-size:13px;color:#6E6672;">Founder, Scepter</span></td></tr>
</table></td></tr></table></body></html>`;
  return { subject, html, text };
}

/** Run from the reminders job. A failed email is left for the next run. Returns how many were sent. */
export async function sendYearEndings(deps: YearEndingDeps): Promise<number> {
  let sent = 0;
  for (const m of await deps.due()) {
    try {
      await deps.sendEmail({
        to: m.email,
        ...yearEndingEmail({ firstName: m.first_name, churchName: m.church_name, endsAt: m.ends_at, timezone: m.timezone, appUrl: deps.appUrl }),
      });
      await deps.markEmailed(m.user_id);
      sent++;
    } catch (e) {
      console.error('year-ending email not sent:', String((e as Error)?.message ?? e).slice(0, 200));
    }
  }
  return sent;
}

export function supabaseYearEndingStore(admin: { rpc(fn: string, args?: Record<string, unknown>): PromiseLike<{ data: unknown; error: unknown }> }) {
  return {
    async due() {
      const { data, error } = await admin.rpc('church_years_ending');
      if (error) throw error;
      return (data ?? []) as YearEnding[];
    },
    async markEmailed(userId: string) {
      const { error } = await admin.rpc('mark_church_year_emailed', { p_user: userId });
      if (error) throw error;
    },
  };
}
