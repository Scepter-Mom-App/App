// Payment tests (spec: "Write tests for payments"). Stripe's own library signs and verifies the
// webhook messages here, so signature checking is tested for real; Stripe's servers are faked.
import { afterEach, describe, expect, it, vi } from 'vitest';
import Stripe from 'stripe';
import { checkoutParams, handleBilling, handleStripeWebhook, rowFromSubscription, type BillingStore, type SubscriptionRow } from '../functions/_shared/billing.ts';
import { FOUNDING_LIMIT, FREE_PRAYERS, PLANS, YEARLY_MAX_CENTS, availablePlans, formatPrice, mayReceivePrayer } from '../functions/_shared/plans.ts';

const USER = { id: 'user-1', email: 'mom@example.com' };
const APP = 'https://scepter-mom-app.github.io/App/';
const WHSEC = 'whsec_test_secret';
const real = new Stripe('sk_test_dummy');

function memoryStore(initial: SubscriptionRow | null = null, foundingLeft = 500) {
  let row: SubscriptionRow | null = initial;
  const store: BillingStore = {
    userFromToken: async (t) => (t === 'good' ? USER : null),
    getSubscription: async () => row,
    saveSubscription: vi.fn(async (r) => {
      row = { ...(row ?? ({} as SubscriptionRow)), ...r } as SubscriptionRow;
    }),
    foundingSpotsLeft: async () => foundingLeft,
  };
  return { store, get: () => row };
}

function fakeStripe(sub?: Partial<Stripe.Subscription>) {
  return {
    customers: { create: vi.fn(async () => ({ id: 'cus_123' })) },
    checkout: { sessions: { create: vi.fn(async () => ({ url: 'https://checkout.stripe.com/c/pay/cs_test' })) } },
    billingPortal: { sessions: { create: vi.fn(async () => ({ url: 'https://billing.stripe.com/p/session/test' })) } },
    subscriptions: { retrieve: vi.fn(async () => subscription(sub)) },
    webhooks: real.webhooks,
  } as unknown as Stripe & {
    customers: { create: ReturnType<typeof vi.fn> };
    checkout: { sessions: { create: ReturnType<typeof vi.fn> } };
    billingPortal: { sessions: { create: ReturnType<typeof vi.fn> } };
    subscriptions: { retrieve: ReturnType<typeof vi.fn> };
  };
}

function subscription(over: Partial<Stripe.Subscription> = {}): Stripe.Subscription {
  return {
    id: 'sub_1',
    customer: 'cus_123',
    status: 'trialing',
    metadata: { user_id: USER.id, plan: 'yearly' },
    trial_start: 1_796_000_000,
    trial_end: 1_796_600_000,
    cancel_at_period_end: false,
    items: { data: [{ current_period_end: 1_796_600_000 }] },
    ...over,
  } as unknown as Stripe.Subscription;
}

const post = (body: unknown, token = 'good') =>
  new Request('https://x/billing', { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify(body) });

function signed(event: object, secret = WHSEC) {
  const payload = JSON.stringify(event);
  const header = real.webhooks.generateTestHeaderString({ payload, secret });
  return new Request('https://x/stripe-webhook', { method: 'POST', headers: { 'Stripe-Signature': header }, body: payload });
}

afterEach(() => {
  PLANS.founding.available = true;
});

describe('plans (one config file)', () => {
  it('match the spec', () => {
    expect(PLANS.monthly).toMatchObject({ amountCents: 499, interval: 'month', trialDays: 7 });
    expect(PLANS.yearly).toMatchObject({ interval: 'year', trialDays: 7 });
    expect(PLANS.founding).toMatchObject({ amountCents: 3000, interval: 'year' });
    expect(FREE_PRAYERS).toBe(3);
  });

  it('never prices the yearly plan above $49', () => {
    expect(PLANS.yearly.amountCents).toBeLessThanOrEqual(YEARLY_MAX_CENTS);
  });

  it('can switch the founding offer off', () => {
    PLANS.founding.available = false;
    expect(availablePlans().map((p) => p.id)).toEqual(['yearly', 'monthly']);
  });

  it('formats prices plainly', () => {
    expect(formatPrice(499)).toBe('$4.99');
    expect(formatPrice(3900)).toBe('$39');
  });

  it('gives 3 free prayers, then needs a membership', () => {
    expect(mayReceivePrayer(null, 0)).toBe(true);
    expect(mayReceivePrayer(null, 2)).toBe(true);
    expect(mayReceivePrayer(null, 3)).toBe(false);
    expect(mayReceivePrayer('trialing', 99)).toBe(true);
    expect(mayReceivePrayer('canceled', 3)).toBe(false);
  });
});

describe('checkout', () => {
  it('charges the configured price, with a 7-day trial the first time', () => {
    const p = checkoutParams({ plan: 'monthly', userId: USER.id, customerId: 'cus_1', hadTrial: false, appUrl: APP });
    expect(p.mode).toBe('subscription');
    expect(p.line_items![0].price_data).toMatchObject({ currency: 'usd', unit_amount: 499, recurring: { interval: 'month' } });
    expect(p.subscription_data).toEqual({ metadata: { user_id: USER.id, plan: 'monthly' }, trial_period_days: 7 });
    expect(p.success_url).toBe(`${APP}membership?checkout=success`);
    expect(p.cancel_url).toBe(`${APP}membership?checkout=cancelled`);
  });

  it('never offers a second free trial', () => {
    const p = checkoutParams({ plan: 'yearly', userId: USER.id, customerId: 'cus_1', hadTrial: true, appUrl: APP });
    expect(p.subscription_data).not.toHaveProperty('trial_period_days');
  });

  it('requires her to be signed in', async () => {
    const res = await handleBilling(post({ action: 'checkout', plan: 'yearly' }, 'bad'), { stripe: fakeStripe(), store: memoryStore().store, appUrl: APP });
    expect(res.status).toBe(401);
  });

  it('creates her Stripe customer once and returns the checkout link', async () => {
    const stripe = fakeStripe();
    const m = memoryStore();
    const res = await handleBilling(post({ action: 'checkout', plan: 'founding' }), { stripe, store: m.store, appUrl: APP });
    expect(await res.json()).toEqual({ url: 'https://checkout.stripe.com/c/pay/cs_test' });
    expect(stripe.customers.create).toHaveBeenCalledWith({ email: USER.email, metadata: { user_id: USER.id } });
    expect(m.get()?.stripe_customer_id).toBe('cus_123');

    await handleBilling(post({ action: 'checkout', plan: 'founding' }), { stripe, store: m.store, appUrl: APP });
    expect(stripe.customers.create).toHaveBeenCalledTimes(1);
    expect(stripe.checkout.sessions.create.mock.calls[1][0].customer).toBe('cus_123');
  });

  it('refuses a plan that is switched off', async () => {
    PLANS.founding.available = false;
    const res = await handleBilling(post({ action: 'checkout', plan: 'founding' }), { stripe: fakeStripe(), store: memoryStore().store, appUrl: APP });
    expect(res.status).toBe(400);
  });

  it('closes the founding offer after 500 founding members', async () => {
    const res = await handleBilling(post({ action: 'checkout', plan: 'founding' }), { stripe: fakeStripe(), store: memoryStore(null, 0).store, appUrl: APP });
    expect(res.status).toBe(410);
    const yearly = await handleBilling(post({ action: 'checkout', plan: 'yearly' }), { stripe: fakeStripe(), store: memoryStore(null, 0).store, appUrl: APP });
    expect(yearly.status).toBe(200);
  });

  it('hides the founding plan once its places are gone', () => {
    expect(availablePlans(0).map((p) => p.id)).toEqual(['yearly', 'monthly']);
    expect(availablePlans(12).map((p) => p.id)).toEqual(['founding', 'yearly', 'monthly']);
    expect(FOUNDING_LIMIT).toBe(500);
  });

  it('refuses unknown plans', async () => {
    const res = await handleBilling(post({ action: 'checkout', plan: 'lifetime' }), { stripe: fakeStripe(), store: memoryStore().store, appUrl: APP });
    expect(res.status).toBe(400);
  });

  it('does not let a current member start a second membership', async () => {
    const m = memoryStore({ user_id: USER.id, stripe_customer_id: 'cus_123', status: 'active' } as SubscriptionRow);
    const res = await handleBilling(post({ action: 'checkout', plan: 'monthly' }), { stripe: fakeStripe(), store: m.store, appUrl: APP });
    expect(res.status).toBe(409);
  });
});

describe('customer portal (manage or cancel)', () => {
  it('opens Stripe’s portal and returns her to Settings', async () => {
    const stripe = fakeStripe();
    const m = memoryStore({ user_id: USER.id, stripe_customer_id: 'cus_123', status: 'active' } as SubscriptionRow);
    const res = await handleBilling(post({ action: 'portal' }), { stripe, store: m.store, appUrl: APP });
    expect(await res.json()).toEqual({ url: 'https://billing.stripe.com/p/session/test' });
    expect(stripe.billingPortal.sessions.create).toHaveBeenCalledWith({ customer: 'cus_123', return_url: `${APP}settings` });
  });

  it('needs an existing membership', async () => {
    const res = await handleBilling(post({ action: 'portal' }), { stripe: fakeStripe(), store: memoryStore().store, appUrl: APP });
    expect(res.status).toBe(400);
  });
});

describe('Stripe webhook', () => {
  const event = (type: string, object: object) => ({ id: 'evt_1', object: 'event', type, data: { object } });

  it('rejects a message without a valid Stripe signature and changes nothing', async () => {
    const m = memoryStore();
    const res = await handleStripeWebhook(signed(event('customer.subscription.updated', { id: 'sub_1' }), 'whsec_wrong'), {
      stripe: fakeStripe(),
      store: m.store,
      webhookSecret: WHSEC,
    });
    expect(res.status).toBe(400);
    expect(m.store.saveSubscription).not.toHaveBeenCalled();
  });

  it('rejects a message with no signature at all', async () => {
    const m = memoryStore();
    const req = new Request('https://x', { method: 'POST', body: '{}' });
    expect((await handleStripeWebhook(req, { stripe: fakeStripe(), store: m.store, webhookSecret: WHSEC })).status).toBe(400);
  });

  it('records a new trial after checkout, re-reading the subscription from Stripe', async () => {
    const stripe = fakeStripe();
    const m = memoryStore();
    const res = await handleStripeWebhook(
      signed(event('checkout.session.completed', { id: 'cs_1', subscription: 'sub_1', client_reference_id: USER.id })),
      { stripe, store: m.store, webhookSecret: WHSEC },
    );
    expect(res.status).toBe(200);
    expect(stripe.subscriptions.retrieve).toHaveBeenCalledWith('sub_1');
    expect(m.get()).toMatchObject({
      user_id: USER.id,
      stripe_customer_id: 'cus_123',
      stripe_subscription_id: 'sub_1',
      plan: 'yearly',
      status: 'trialing',
      had_trial: true,
      current_period_end: new Date(1_796_600_000 * 1000).toISOString(),
    });
  });

  it('records a cancellation (access until the period ends, then canceled)', async () => {
    const m = memoryStore({ user_id: USER.id, status: 'active', had_trial: true } as SubscriptionRow);
    await handleStripeWebhook(signed(event('customer.subscription.updated', { id: 'sub_1' })), {
      stripe: fakeStripe({ status: 'active', cancel_at_period_end: true, trial_start: null, trial_end: null }),
      store: m.store,
      webhookSecret: WHSEC,
    });
    expect(m.get()).toMatchObject({ status: 'active', cancel_at_period_end: true, had_trial: true });

    await handleStripeWebhook(signed(event('customer.subscription.deleted', { id: 'sub_1' })), {
      stripe: fakeStripe({ status: 'canceled', trial_start: null, trial_end: null }),
      store: m.store,
      webhookSecret: WHSEC,
    });
    expect(m.get()?.status).toBe('canceled');
    expect(m.get()?.had_trial).toBe(true); // a used trial stays used
  });

  it('ignores events it does not need', async () => {
    const m = memoryStore();
    const res = await handleStripeWebhook(signed(event('invoice.created', { id: 'in_1' })), { stripe: fakeStripe(), store: m.store, webhookSecret: WHSEC });
    expect(res.status).toBe(200);
    expect(m.store.saveSubscription).not.toHaveBeenCalled();
  });

  it('maps Stripe subscriptions to stored rows', () => {
    const row = rowFromSubscription(subscription({ metadata: { user_id: 'u', plan: 'nonsense' } }), 'u');
    expect(row.plan).toBeNull();
    expect(row.trial_end).toBe(new Date(1_796_600_000 * 1000).toISOString());
  });
});
