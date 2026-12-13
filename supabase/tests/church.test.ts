// Church sponsorship (Barbara, 2026-12-13): the form's checks, Stripe Checkout, the webhook making codes and emailing
// the contact once, the private links, the year-ending email, and no founding price after a church year.
// Stripe's own library signs and verifies the webhook messages, so signature checking is real.
import { describe, expect, it, vi } from 'vitest';
import Stripe from 'stripe';
import { handleBilling, handleStripeWebhook, type BillingStore } from '../functions/_shared/billing.ts';
import {
  NOT_A_DONATION,
  announcement,
  cardsLink,
  churchCheckoutParams,
  churchEmail,
  fulfilChurch,
  handleChurch,
  readOrder,
  reportLink,
  sendYearEndings,
  yearEndingEmail,
  type ChurchBatch,
  type ChurchStore,
  type YearEnding,
} from '../functions/_shared/church.ts';
import { handleReminders, type RemindersStore } from '../functions/_shared/remindersRequest.ts';
import type { Email } from '../functions/_shared/gifts.ts';
import { CHURCH, GIFT, PLANS } from '../functions/_shared/plans.ts';

const APP = 'https://app.scepter.mom/';
const SITE = 'https://scepter.mom/';
const WHSEC = 'whsec_test_secret';
const real = new Stripe('sk_test_dummy');
const TOKEN_C = 'c'.repeat(64);
const TOKEN_R = 'r'.repeat(64);

const order = { church: 'Grace Chapel', contactName: 'Ruth Moore', contactEmail: 'ruth@example.com', quantity: 5 };
const post = (body: unknown) => new Request('https://x/church', { method: 'POST', body: JSON.stringify(body) });

function churchStore() {
  const batches = new Map<string, { batch: ChurchBatch; emailed: boolean; calls: unknown[] }>();
  const store: ChurchStore = {
    batchForSession: vi.fn(async (o) => {
      let b = batches.get(o.sessionId);
      if (!b) {
        const codes = Array.from({ length: o.quantity }, (_, i) => `ABCD${i}-23456`);
        b = { batch: { churchName: o.church, expiresOn: '2027-12-13', codes, cardsToken: null, reportToken: null }, emailed: false, calls: [] };
        batches.set(o.sessionId, b);
      }
      b.calls.push(o);
      return { ...b.batch, cardsToken: b.emailed ? null : TOKEN_C, reportToken: b.emailed ? null : TOKEN_R };
    }),
    markEmailed: vi.fn(async (id: string) => {
      batches.get(id)!.emailed = true;
    }),
  };
  return { store, batches };
}

function paidSession(over: Partial<Stripe.Checkout.Session> = {}): Stripe.Checkout.Session {
  return {
    id: 'cs_test_church1',
    object: 'checkout.session',
    mode: 'payment',
    payment_status: 'paid',
    amount_total: 19995,
    customer_details: { email: 'ruth@example.com' },
    metadata: { kind: 'church', church_name: 'Grace Chapel', contact_name: 'Ruth Moore', contact_email: 'ruth@example.com', quantity: '5' },
    ...over,
  } as Stripe.Checkout.Session;
}

function signed(event: object, secret = WHSEC) {
  const payload = JSON.stringify(event);
  const header = real.webhooks.generateTestHeaderString({ payload, secret });
  return new Request('https://x/stripe-webhook', { method: 'POST', headers: { 'Stripe-Signature': header }, body: payload });
}

const billingStore = (over: Partial<BillingStore> = {}): BillingStore => ({
  userFromToken: async () => ({ id: 'user-1', email: 'mom@example.com' }),
  getSubscription: async () => null,
  saveSubscription: vi.fn(async () => {}),
  foundingSpotsLeft: async () => 500,
  ...over,
});

describe('the church form', () => {
  it('a membership costs the gift price, 5 to 200 at a time', () => {
    expect(CHURCH.amountCents).toBe(GIFT.amountCents);
    expect(CHURCH.amountCents).toBe(3999);
    expect([CHURCH.min, CHURCH.max]).toEqual([5, 200]);
  });

  it('needs a church, a name, an email and 5–200 memberships', () => {
    expect(readOrder(order)).toEqual(order);
    expect(readOrder({ ...order, quantity: '12' })).toEqual({ ...order, quantity: 12 });
    expect(readOrder({ ...order, quantity: 4 })).toBeNull();
    expect(readOrder({ ...order, quantity: 201 })).toBeNull();
    expect(readOrder({ ...order, quantity: 5.5 })).toBeNull();
    expect(readOrder({ ...order, church: 'X' })).toBeNull();
    expect(readOrder({ ...order, contactName: '  ' })).toBeNull();
    expect(readOrder({ ...order, contactEmail: 'ruth' })).toBeNull();
  });

  it('answers the price from plans.ts for the page to show the total', async () => {
    const res = await handleChurch(post({ action: 'price' }), { stripe: {} as never, siteUrl: SITE });
    expect(await res.json()).toEqual({ amountCents: 3999, min: 5, max: 200 });
  });

  it('checkout: one payment, quantity = memberships, receipt to the contact, never called a donation', () => {
    const p = churchCheckoutParams({ ...order, siteUrl: SITE });
    expect(p.mode).toBe('payment');
    expect(p.line_items).toHaveLength(1);
    expect(p.line_items![0].quantity).toBe(5);
    expect(p.line_items![0].price_data).toMatchObject({ currency: 'usd', unit_amount: 3999 });
    expect(p.line_items![0].price_data).not.toHaveProperty('recurring');
    expect(p).not.toHaveProperty('subscription_data');
    expect(p.customer_email).toBe('ruth@example.com');
    expect(p.payment_intent_data).toMatchObject({ receipt_email: 'ruth@example.com' });
    expect(p.payment_intent_data!.description).toContain('not a tax-deductible donation');
    expect(p.line_items![0].price_data!.product_data!.description).toContain('not a tax-deductible donation');
    expect((p.custom_text!.submit as { message: string }).message).toBe(NOT_A_DONATION);
    expect(p.metadata).toEqual({ kind: 'church', church_name: 'Grace Chapel', contact_name: 'Ruth Moore', contact_email: 'ruth@example.com', quantity: '5' });
    expect(p.success_url).toBe(`${SITE}churches/?thanks=1`);
    expect(p.cancel_url).toBe(`${SITE}churches/`);
  });

  it('needs no account; refuses a form outside the limits without calling Stripe', async () => {
    const create = vi.fn(async () => ({ url: 'https://checkout.stripe.com/c/pay/cs_test' }));
    const stripe = { checkout: { sessions: { create } } };
    const ok = await handleChurch(post({ action: 'checkout', ...order }), { stripe, siteUrl: SITE });
    expect(await ok.json()).toEqual({ url: 'https://checkout.stripe.com/c/pay/cs_test' });
    const bad = await handleChurch(post({ action: 'checkout', ...order, quantity: 1000 }), { stripe, siteUrl: SITE });
    expect(bad.status).toBe(400);
    expect(create).toHaveBeenCalledTimes(1);
  });
});

describe('after payment', () => {
  const deps = () => {
    const s = churchStore();
    const sent: Email[] = [];
    return { ...s, sent, churches: { store: s.store, sendEmail: vi.fn(async (e: Email) => void sent.push(e)), appUrl: APP } };
  };
  const completed = (session: Stripe.Checkout.Session) => ({ id: 'evt_1', type: 'checkout.session.completed', data: { object: session } });

  it('makes the batch and emails the contact once, even if Stripe sends the event twice', async () => {
    const d = deps();
    const store = billingStore();
    const run = () => handleStripeWebhook(signed(completed(paidSession())), { stripe: { webhooks: real.webhooks } as never, store, webhookSecret: WHSEC, churches: d.churches });
    expect((await run()).status).toBe(200);
    expect((await run()).status).toBe(200);
    expect(d.sent).toHaveLength(1);
    expect(d.sent[0].to).toBe('ruth@example.com');
    expect(d.sent[0].subject).toBe('Your Scepter codes for Grace Chapel');
    for (let i = 0; i < 5; i++) expect(d.sent[0].text).toContain(`ABCD${i}-23456`);
    expect(d.store.batchForSession).toHaveBeenCalledWith({ sessionId: 'cs_test_church1', ...order, paidCents: 19995 });
    expect(store.saveSubscription).not.toHaveBeenCalled();
  });

  it('if the email fails, answers 500 so Stripe tries again, and sends it on the retry', async () => {
    const d = deps();
    d.churches.sendEmail.mockRejectedValueOnce(new Error('email not sent (500)'));
    const run = () => handleStripeWebhook(signed(completed(paidSession())), { stripe: { webhooks: real.webhooks } as never, store: billingStore(), webhookSecret: WHSEC, churches: d.churches });
    await expect(run()).rejects.toThrow(/email not sent/);
    expect((await run()).status).toBe(200);
    expect(d.sent).toHaveLength(1);
  });

  it('without the email key yet, answers 500 (Stripe keeps trying); unpaid makes nothing', async () => {
    const res = await handleStripeWebhook(signed(completed(paidSession())), { stripe: { webhooks: real.webhooks } as never, store: billingStore(), webhookSecret: WHSEC });
    expect(res.status).toBe(500);
    const d = deps();
    expect(await fulfilChurch(paidSession({ payment_status: 'unpaid' }), d.churches)).toBeNull();
    expect(d.store.batchForSession).not.toHaveBeenCalled();
  });

  it('rejects a forged event', async () => {
    const d = deps();
    const res = await handleStripeWebhook(signed(completed(paidSession()), 'whsec_wrong'), { stripe: { webhooks: real.webhooks } as never, store: billingStore(), webhookSecret: WHSEC, churches: d.churches });
    expect(res.status).toBe(400);
    expect(d.store.batchForSession).not.toHaveBeenCalled();
  });
});

describe('the contact’s email', () => {
  const e = churchEmail({
    church: 'Grace <Chapel>',
    contactName: 'Ruth',
    codes: ['AAAAA-22222', 'BBBBB-33333'],
    expiresOn: '2027-12-13',
    paidCents: 7998,
    cardsUrl: cardsLink(APP, TOKEN_C),
    reportUrl: reportLink(APP, TOKEN_R),
    appUrl: APP,
  });

  it('has the thank-you, every code, the cards and report links, and how to redeem on the existing screen', () => {
    expect(e.text).toContain('Thank you, Ruth.');
    expect(e.text).toContain('AAAAA-22222');
    expect(e.text).toContain('BBBBB-33333');
    expect(e.text).toContain(`${APP}church/cards#t=${TOKEN_C}`);
    expect(e.text).toContain(`${APP}church/report#t=${TOKEN_R}`);
    expect(e.text).toContain('open app.scepter.mom/redeem');
    expect(e.text).toContain('Codes can be used until December 13, 2027.');
    expect(e.text).toContain('It never shows who used them.');
  });

  it('has the announcement and says plainly it is a purchase, not a donation', () => {
    expect(e.text).toContain(announcement({ church: 'Grace <Chapel>', contactName: 'Ruth', appUrl: APP }));
    expect(e.text).toContain('Paid once: $79.98 for 2 memberships.');
    expect(e.text).toContain(NOT_A_DONATION);
    expect(e.html).toContain(NOT_A_DONATION);
  });

  it('escapes the church name in the HTML', () => {
    expect(e.html).toContain('Grace &lt;Chapel&gt;');
    expect(e.html).not.toContain('Grace <Chapel>');
  });
});

describe('14 days before a church year ends', () => {
  const mom: YearEnding = { user_id: 'u1', email: 'mom@example.com', first_name: 'Ana', timezone: 'America/Chicago', church_name: 'Grace Chapel', ends_at: '2027-12-20T15:00:00Z' };

  it('invites her to continue at the regular price, never founding, with nothing charged', () => {
    const e = yearEndingEmail({ firstName: 'Ana', churchName: 'Grace Chapel', endsAt: mom.ends_at, timezone: mom.timezone, appUrl: APP });
    expect(e.subject).toBe('Your year of Scepter ends on December 20, 2027');
    expect(e.text).toContain('Hi Ana,');
    expect(e.text).toContain('from Grace Chapel');
    expect(e.text).toContain('$39.99 a year or $9.99 a month');
    expect(PLANS.yearly.amountCents).toBe(3999);
    expect(e.text).not.toContain('$29.99');
    expect(e.text).not.toMatch(/founding/i);
    expect(e.text).toContain('Nothing will be charged unless you choose a membership.');
    expect(e.text).toContain(`${APP}membership`);
  });

  it('sends once per mom and marks it; a failed email is left for the next run', async () => {
    const markEmailed = vi.fn(async () => {});
    const sendEmail = vi.fn(async () => {}).mockRejectedValueOnce(new Error('down'));
    const deps = { due: async () => [mom, { ...mom, user_id: 'u2', email: 'two@example.com' }], markEmailed, sendEmail, appUrl: APP };
    expect(await sendYearEndings(deps)).toBe(1);
    expect(markEmailed).toHaveBeenCalledTimes(1);
    expect(markEmailed).toHaveBeenCalledWith('u2');
  });

  it('runs on the reminders job; an email problem never stops reminders', async () => {
    const store = {
      getKeys: async () => ({ publicKey: 'p', privateKey: 'k' }),
      due: async () => [],
    } as unknown as RemindersStore;
    const req = new Request('https://x/reminders', { method: 'POST', body: JSON.stringify({ action: 'send' }) });
    const ok = { due: async () => [mom], markEmailed: vi.fn(async () => {}), sendEmail: vi.fn(async () => {}), appUrl: APP };
    expect(await (await handleReminders(req.clone(), { store, appUrl: APP, subject: 's', yearEndings: ok })).json()).toEqual({ sent: 0, removed: 0, failed: 0, emailed: 1 });
    const broken = { ...ok, due: async () => Promise.reject(new Error('db')) };
    expect(await (await handleReminders(req.clone(), { store, appUrl: APP, subject: 's', yearEndings: broken })).json()).toEqual({ sent: 0, removed: 0, failed: 0, emailed: 0 });
  });
});

describe('no founding price after a church year', () => {
  const req = (plan: string) =>
    new Request('https://x/billing', { method: 'POST', headers: { Authorization: 'Bearer good' }, body: JSON.stringify({ action: 'checkout', plan }) });

  it('founding is refused; the regular yearly price is offered instead', async () => {
    const create = vi.fn(async () => ({ id: 'x', url: 'https://checkout' }));
    const stripe = { customers: { create }, checkout: { sessions: { create } }, prices: { list: async () => ({ data: [{ id: 'price_1' }] }) } } as never;
    const store = billingStore({ hadChurchYear: async () => true });
    expect((await handleBilling(req('founding'), { stripe, store, appUrl: APP })).status).toBe(410);
    expect(create).not.toHaveBeenCalled();
    expect((await handleBilling(req('yearly'), { stripe, store, appUrl: APP })).status).toBe(200);
  });
});
