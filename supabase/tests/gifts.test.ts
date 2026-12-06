// Gift memberships (Milestone 6): checkout, the gift card after payment, the webhook email, Resend.
// Stripe's own library signs and verifies the webhook messages, so signature checking is real.
import { describe, expect, it, vi } from 'vitest';
import Stripe from 'stripe';
import { handleBilling, handleStripeWebhook, type BillingStore } from '../functions/_shared/billing.ts';
import {
  MESSAGE_MAX,
  NAME_MAX,
  cleanText,
  giftCheckoutParams,
  giftEmail,
  handleGift,
  redeemLink,
  resendSender,
  type Email,
  type GiftStore,
} from '../functions/_shared/gifts.ts';
import { GIFT, hasAccess } from '../functions/_shared/plans.ts';

const APP = 'https://scepter-mom-app.github.io/App/';
const WHSEC = 'whsec_test_secret';
const real = new Stripe('sk_test_dummy');

function giftStore() {
  const codes = new Map<string, { code: string; name: string | null; message: string | null; emailedAt: string | null }>();
  let n = 0;
  const store: GiftStore = {
    createGiftCode: vi.fn(async (id, name, message) => {
      if (!codes.has(id)) codes.set(id, { code: `ABCDE-2345${n++}`, name, message, emailedAt: null });
      return codes.get(id)!.code;
    }),
    emailedAt: async (id) => codes.get(id)?.emailedAt ?? null,
    markEmailed: async (id) => {
      codes.get(id)!.emailedAt = 'now';
    },
  };
  return { store, codes };
}

function deps(sessionOver: Partial<Stripe.Checkout.Session> = {}) {
  const { store, codes } = giftStore();
  const sent: Email[] = [];
  const session = {
    id: 'cs_test_gift123',
    mode: 'payment',
    payment_status: 'paid',
    metadata: { kind: 'gift', recipient_name: 'Ruth', message: 'You are not alone.\nLove, Naomi' },
    customer_details: { email: 'giver@example.com' },
    ...sessionOver,
  } as unknown as Stripe.Checkout.Session;
  const stripe = {
    checkout: {
      sessions: {
        create: vi.fn(async (_p: Stripe.Checkout.SessionCreateParams) => ({ url: 'https://checkout.stripe.com/c/pay/cs_test_gift123' })),
        retrieve: vi.fn(async (id: string) => {
          if (id !== session.id) throw new Error('No such checkout session');
          return session;
        }),
      },
    },
  };
  const gifts = { store, sendEmail: vi.fn(async (e: Email) => void sent.push(e)), appUrl: APP };
  return { stripe, gifts, codes, sent, session };
}

const post = (body: unknown) => new Request('https://x/gift', { method: 'POST', body: JSON.stringify(body) });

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

describe('gift price and checkout', () => {
  it('a gift is $39, paid once (no subscription, no trial)', () => {
    expect(GIFT.amountCents).toBe(3900);
    const p = giftCheckoutParams({ recipientName: 'Ruth', message: 'Hi', appUrl: APP });
    expect(p.mode).toBe('payment');
    expect(p.line_items![0].price_data).toMatchObject({ currency: 'usd', unit_amount: 3900 });
    expect(p.line_items![0].price_data).not.toHaveProperty('recurring');
    expect(p).not.toHaveProperty('subscription_data');
    expect(p.metadata).toEqual({ kind: 'gift', recipient_name: 'Ruth', message: 'Hi' });
    expect(p.success_url).toBe(`${APP}gift/thanks?session_id={CHECKOUT_SESSION_ID}`);
    expect(p.cancel_url).toBe(`${APP}gift?checkout=cancelled`);
  });

  it('needs no account and cleans the name and message', async () => {
    const d = deps();
    const res = await handleGift(post({ action: 'checkout', recipientName: '  Ruth​  Ann ', message: 'x'.repeat(400) }), d);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ url: 'https://checkout.stripe.com/c/pay/cs_test_gift123' });
    const params = d.stripe.checkout.sessions.create.mock.calls[0][0];
    expect(params.metadata!.recipient_name).toBe('Ruth Ann');
    expect(params.metadata!.message).toHaveLength(MESSAGE_MAX);
  });

  it('cleanText keeps line breaks in a message, cuts to length, and drops empty text', () => {
    expect(cleanText('Love,\r\n\r\n\r\nMom', 300, true)).toBe('Love,\n\nMom');
    expect(cleanText('a'.repeat(100), NAME_MAX)).toHaveLength(NAME_MAX);
    expect(cleanText('   ', 10)).toBeNull();
    expect(cleanText(42, 10)).toBeNull();
  });

  it('refuses other actions and bad bodies', async () => {
    const d = deps();
    expect((await handleGift(post({ action: 'free' }), d)).status).toBe(400);
    expect((await handleGift(new Request('https://x/gift', { method: 'POST', body: '{' }), d)).status).toBe(400);
    expect((await handleGift(new Request('https://x/gift', { method: 'GET' }), d)).status).toBe(405);
  });
});

describe('the gift card after payment', () => {
  it('shows the code, name and message once Stripe says it is paid (and does not email: the webhook does)', async () => {
    const d = deps();
    const res = await handleGift(post({ action: 'card', sessionId: 'cs_test_gift123' }), d);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ code: 'ABCDE-23450', recipientName: 'Ruth', message: 'You are not alone.\nLove, Naomi' });
    expect(d.sent).toEqual([]);
    // Reloading the page shows the same code.
    const again = await (await handleGift(post({ action: 'card', sessionId: 'cs_test_gift123' }), d)).json();
    expect(again.code).toBe('ABCDE-23450');
  });

  it('not paid yet: no code, "pending"', async () => {
    const d = deps({ payment_status: 'unpaid' });
    const res = await handleGift(post({ action: 'card', sessionId: 'cs_test_gift123' }), d);
    expect(res.status).toBe(202);
    expect(d.codes.size).toBe(0);
  });

  it('a membership checkout or an unknown session is not a gift', async () => {
    expect((await handleGift(post({ action: 'card', sessionId: 'cs_test_other999' }), deps())).status).toBe(404);
    const sub = deps({ mode: 'subscription', metadata: {} });
    expect((await handleGift(post({ action: 'card', sessionId: 'cs_test_gift123' }), sub)).status).toBe(404);
    expect((await handleGift(post({ action: 'card', sessionId: 'not-a-session' }), deps())).status).toBe(400);
  });
});

describe('Stripe webhook: gifts', () => {
  const completed = (session: Stripe.Checkout.Session) => ({ id: 'evt_1', type: 'checkout.session.completed', data: { object: session } });

  it('makes the code and emails it to the buyer once, even if Stripe sends the event twice', async () => {
    const d = deps();
    const store = billingStore();
    const run = () => handleStripeWebhook(signed(completed(d.session)), { stripe: { webhooks: real.webhooks } as never, store, webhookSecret: WHSEC, gifts: d.gifts });
    expect((await run()).status).toBe(200);
    expect((await run()).status).toBe(200);
    expect(d.sent).toHaveLength(1);
    expect(d.sent[0].to).toBe('giver@example.com');
    expect(d.sent[0].text).toContain('ABCDE-23450');
    expect(store.saveSubscription).not.toHaveBeenCalled();
  });

  it('the card page and the webhook give the same code', async () => {
    const d = deps();
    const card = await (await handleGift(post({ action: 'card', sessionId: 'cs_test_gift123' }), d)).json();
    await handleStripeWebhook(signed(completed(d.session)), { stripe: { webhooks: real.webhooks } as never, store: billingStore(), webhookSecret: WHSEC, gifts: d.gifts });
    expect(d.sent[0].text).toContain(card.code);
  });

  it('if the email fails, answers 500 so Stripe tries again, and sends it on the retry', async () => {
    const d = deps();
    d.gifts.sendEmail.mockRejectedValueOnce(new Error('email not sent (500)'));
    const run = () => handleStripeWebhook(signed(completed(d.session)), { stripe: { webhooks: real.webhooks } as never, store: billingStore(), webhookSecret: WHSEC, gifts: d.gifts });
    await expect(run()).rejects.toThrow(/email not sent/); // the function turns this into a 500
    expect((await run()).status).toBe(200);
    expect(d.sent).toHaveLength(1);
  });

  it('without the email key set up yet, answers 500 (Stripe keeps trying) and makes nothing', async () => {
    const d = deps();
    const res = await handleStripeWebhook(signed(completed(d.session)), { stripe: { webhooks: real.webhooks } as never, store: billingStore(), webhookSecret: WHSEC });
    expect(res.status).toBe(500);
    expect(d.codes.size).toBe(0);
  });

  it('rejects a forged gift event', async () => {
    const d = deps();
    const res = await handleStripeWebhook(signed(completed(d.session), 'whsec_wrong'), { stripe: { webhooks: real.webhooks } as never, store: billingStore(), webhookSecret: WHSEC, gifts: d.gifts });
    expect(res.status).toBe(400);
    expect(d.codes.size).toBe(0);
  });
});

describe('the gift email', () => {
  const e = giftEmail({ code: 'K7QX2-MP4RW', recipientName: 'Ruth <b>', message: 'Love,\nMom & Dad', appUrl: APP });

  it('has the code, her redeem link, how to use it, and that it never renews', () => {
    expect(e.subject).toBe('Your Scepter gift for Ruth <b>');
    expect(e.text).toContain('Gift code: K7QX2-MP4RW');
    expect(e.text).toContain(`${APP}redeem?code=K7QX2-MP4RW`);
    expect(e.text).toContain('No card needed');
    expect(e.text).toContain('It never renews');
    expect(e.html).toContain(redeemLink(APP, 'K7QX2-MP4RW'));
  });

  it('escapes what the buyer typed in the HTML', () => {
    expect(e.html).toContain('Ruth &lt;b&gt;');
    expect(e.html).toContain('Mom &amp; Dad');
    expect(e.html).not.toContain('<b>');
  });

  it('never uses words Scepter avoids', () => {
    for (const w of ['therapy', 'therapist', 'counsel', 'mental health', 'treatment', 'diagnos', 'crisis']) {
      expect(`${e.subject} ${e.text} ${e.html}`.toLowerCase()).not.toContain(w);
    }
  });

  it('works without a name or message', () => {
    const plain = giftEmail({ code: 'K7QX2-MP4RW', recipientName: null, message: null, appUrl: APP });
    expect(plain.subject).toBe('Your Scepter gift');
    expect(plain.text).not.toContain('Your message');
  });
});

describe('sending through Resend', () => {
  it('posts to Resend from no-reply@scepter.mom with the key, and throws if it fails', async () => {
    const fetchFn = vi.fn(async () => new Response('{}', { status: 200 }));
    await resendSender('re_test', fetchFn as never)({ to: 'giver@example.com', subject: 's', html: 'h', text: 't' });
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.resend.com/emails');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer re_test');
    expect(JSON.parse(init.body as string)).toMatchObject({ from: 'Scepter <no-reply@scepter.mom>', to: ['giver@example.com'] });
    const failing = vi.fn(async () => new Response('no', { status: 422 }));
    await expect(resendSender('re_test', failing as never)({ to: 'x@example.com', subject: 's', html: 'h', text: 't' })).rejects.toThrow(/422/);
  });
});

describe('a gift or church year is a membership', () => {
  it('counts as access everywhere', () => {
    expect(hasAccess('gift')).toBe(true);
  });

  it('she cannot start a paid membership on top of her gift year', async () => {
    const create = vi.fn();
    const stripe = { customers: { create }, checkout: { sessions: { create } } } as never;
    const req = new Request('https://x/billing', { method: 'POST', headers: { Authorization: 'Bearer good' }, body: JSON.stringify({ action: 'checkout', plan: 'yearly' }) });
    const res = await handleBilling(req, { stripe, store: billingStore({ codeYearActive: async () => true }), appUrl: APP });
    expect(res.status).toBe(409);
    expect(create).not.toHaveBeenCalled();
  });
});
