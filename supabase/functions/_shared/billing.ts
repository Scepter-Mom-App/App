/**
 * Memberships with Stripe: checkout, the customer portal, and the webhook that keeps the
 * subscriptions table in step with Stripe. No Deno APIs here, so it can be tested.
 *
 * Prices come from plans.ts (price_data), so nothing needs creating in the Stripe dashboard and
 * changing a price is a one-line edit. Each subscription keeps the price it started with.
 */
import type Stripe from 'stripe';
import { PLANS, hasAccess, isPlanId, type PlanId } from './plans.ts';
import { fulfilGift, isGiftSession, type GiftDeps } from './gifts.ts';

export type SubscriptionRow = {
  user_id: string;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  plan: PlanId | null;
  status: string;
  trial_end: string | null;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  had_trial: boolean;
};

export type BillingStore = {
  userFromToken(token: string): Promise<{ id: string; email: string | null } | null>;
  getSubscription(userId: string): Promise<SubscriptionRow | null>;
  /** Insert or update by user_id. */
  saveSubscription(row: Partial<SubscriptionRow> & { user_id: string }): Promise<void>;
  /** Founding places left (founding_spots_left() in the database). */
  foundingSpotsLeft(): Promise<number>;
  /** Is she in a free year from a gift or church code? */
  codeYearActive?(userId: string): Promise<boolean>;
};

type StripeLike = Pick<Stripe, 'customers' | 'checkout' | 'billingPortal' | 'subscriptions' | 'webhooks'>;

const json = (status: number, body: unknown, headers: Record<string, string>) =>
  new Response(JSON.stringify(body), { status, headers: { ...headers, 'Content-Type': 'application/json' } });

const iso = (sec: number | null | undefined) => (sec ? new Date(sec * 1000).toISOString() : null);

/** What we store about a Stripe subscription. */
export function rowFromSubscription(sub: Stripe.Subscription, userId: string): SubscriptionRow {
  const plan = sub.metadata?.plan;
  // Since Stripe API 2025-03, the billing period lives on each subscription item.
  const periodEnd = Math.max(0, ...(sub.items?.data ?? []).map((i) => i.current_period_end ?? 0));
  return {
    user_id: userId,
    stripe_customer_id: typeof sub.customer === 'string' ? sub.customer : sub.customer?.id ?? null,
    stripe_subscription_id: sub.id,
    plan: isPlanId(plan) ? plan : null,
    status: sub.status,
    trial_end: iso(sub.trial_end),
    current_period_end: iso(periodEnd || null),
    cancel_at_period_end: Boolean(sub.cancel_at_period_end),
    had_trial: Boolean(sub.trial_end) || Boolean(sub.trial_start),
  };
}

/** Checkout for one plan. A free trial is offered only if she has never had one. */
export function checkoutParams(opts: {
  plan: PlanId;
  userId: string;
  customerId: string;
  hadTrial: boolean;
  appUrl: string;
}): Stripe.Checkout.SessionCreateParams {
  const p = PLANS[opts.plan];
  return {
    mode: 'subscription',
    customer: opts.customerId,
    client_reference_id: opts.userId,
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: 'usd',
          unit_amount: p.amountCents,
          recurring: { interval: p.interval },
          product_data: { name: `Scepter ${p.name}` },
        },
      },
    ],
    subscription_data: {
      metadata: { user_id: opts.userId, plan: p.id },
      ...(opts.hadTrial || p.trialDays <= 0 ? {} : { trial_period_days: p.trialDays }),
    },
    // Honest checkout: no pre-checked extras, no promo-code nagging.
    allow_promotion_codes: false,
    success_url: `${opts.appUrl}membership?checkout=success`,
    cancel_url: `${opts.appUrl}membership?checkout=cancelled`,
  };
}

/** The real store, using a Supabase client with the service role (server only). */
export function supabaseBillingStore(admin: {
  auth: { getUser(token: string): Promise<{ data: { user: { id: string; email?: string | null } | null }; error: unknown }> };
  from(table: string): any; // eslint-disable-line @typescript-eslint/no-explicit-any
  rpc(fn: string, args?: Record<string, unknown>): PromiseLike<{ data: unknown; error: unknown }>;
}): BillingStore {
  return {
    async userFromToken(token) {
      const { data, error } = await admin.auth.getUser(token);
      return error || !data.user ? null : { id: data.user.id, email: data.user.email ?? null };
    },
    async getSubscription(userId) {
      const { data, error } = await admin.from('subscriptions').select('*').eq('user_id', userId).maybeSingle();
      if (error) throw error;
      return data as SubscriptionRow | null;
    },
    async saveSubscription(row) {
      const { error } = await admin.from('subscriptions').upsert(row, { onConflict: 'user_id' });
      // 23503: her account was deleted (Stripe tells us the membership ended afterwards). Nothing to store.
      if (error && (error as { code?: string }).code !== '23503') throw error;
    },
    async foundingSpotsLeft() {
      const { data, error } = await admin.rpc('founding_spots_left');
      if (error) throw error;
      return Number(data ?? 0);
    },
    async codeYearActive(userId) {
      const { data, error } = await admin.rpc('membership_status', { p_user: userId });
      if (error) throw error;
      return data === 'gift';
    },
  };
}

/** POST { action: "checkout", plan } or { action: "portal" } with her session. Returns { url }. */
export async function handleBilling(
  req: Request,
  deps: { stripe: StripeLike; store: BillingStore; appUrl: string },
  cors: Record<string, string> = {},
): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (req.method !== 'POST') return json(405, { error: 'method' }, cors);

  const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  const user = token ? await deps.store.userFromToken(token) : null;
  if (!user) return json(401, { error: 'signed out' }, cors);

  let body: { action?: unknown; plan?: unknown };
  try {
    body = await req.json();
  } catch {
    return json(400, { error: 'body' }, cors);
  }

  const existing = await deps.store.getSubscription(user.id);

  if (body.action === 'portal') {
    if (!existing?.stripe_customer_id) return json(400, { error: 'no membership' }, cors);
    const session = await deps.stripe.billingPortal.sessions.create({
      customer: existing.stripe_customer_id,
      return_url: `${deps.appUrl}settings`,
    });
    return json(200, { url: session.url }, cors);
  }

  if (body.action === 'checkout') {
    if (!isPlanId(body.plan) || !PLANS[body.plan].available) return json(400, { error: 'plan' }, cors);
    if (body.plan === 'founding' && (await deps.store.foundingSpotsLeft()) <= 0) return json(410, { error: 'founding closed' }, cors);
    if (existing && hasAccess(existing.status)) return json(409, { error: 'already a member' }, cors);
    // A gift or church year is a membership too: no second one on top of it.
    if (await deps.store.codeYearActive?.(user.id)) return json(409, { error: 'already a member' }, cors);

    let customerId = existing?.stripe_customer_id ?? null;
    if (!customerId) {
      const customer = await deps.stripe.customers.create({
        email: user.email ?? undefined,
        metadata: { user_id: user.id },
      });
      customerId = customer.id;
      await deps.store.saveSubscription({ user_id: user.id, stripe_customer_id: customerId });
    }
    const session = await deps.stripe.checkout.sessions.create(
      checkoutParams({ plan: body.plan, userId: user.id, customerId, hadTrial: Boolean(existing?.had_trial), appUrl: deps.appUrl }),
    );
    return json(200, { url: session.url }, cors);
  }

  return json(400, { error: 'action' }, cors);
}

const SUBSCRIPTION_EVENTS = new Set([
  'customer.subscription.created',
  'customer.subscription.updated',
  'customer.subscription.deleted',
  'customer.subscription.paused',
  'customer.subscription.resumed',
  'customer.subscription.trial_will_end',
]);

/**
 * Stripe → Scepter. Verifies Stripe's signature, then re-reads the subscription from Stripe and
 * stores its current state, so events arriving late or out of order can never leave stale data.
 */
export async function handleStripeWebhook(
  req: Request,
  deps: {
    stripe: StripeLike;
    store: BillingStore;
    webhookSecret: string;
    cryptoProvider?: Stripe.CryptoProvider;
    /** Gift purchases (one-time payments): make the code and email it to the buyer. */
    gifts?: GiftDeps;
  },
): Promise<Response> {
  if (req.method !== 'POST') return new Response('method', { status: 405 });
  const signature = req.headers.get('Stripe-Signature');
  if (!signature) return new Response('missing signature', { status: 400 });

  const payload = await req.text();
  let event: Stripe.Event;
  try {
    event = await deps.stripe.webhooks.constructEventAsync(payload, signature, deps.webhookSecret, undefined, deps.cryptoProvider);
  } catch {
    return new Response('bad signature', { status: 400 });
  }

  let subscriptionId: string | null = null;
  let userHint: string | null = null;
  if (event.type === 'checkout.session.completed') {
    const s = event.data.object as Stripe.Checkout.Session;
    if (isGiftSession(s)) {
      if (!deps.gifts) return new Response('gifts not set up', { status: 500 }); // Stripe retries later
      await fulfilGift(s, deps.gifts, { email: true });
      return new Response('ok', { status: 200 });
    }
    subscriptionId = typeof s.subscription === 'string' ? s.subscription : s.subscription?.id ?? null;
    userHint = s.client_reference_id ?? null;
  } else if (SUBSCRIPTION_EVENTS.has(event.type)) {
    subscriptionId = (event.data.object as Stripe.Subscription).id;
  } else {
    return new Response('ignored', { status: 200 });
  }
  if (!subscriptionId) return new Response('no subscription', { status: 200 });

  const sub = await deps.stripe.subscriptions.retrieve(subscriptionId);
  const userId = sub.metadata?.user_id || userHint;
  if (!userId) return new Response('no user', { status: 200 });

  const row = rowFromSubscription(sub, userId);
  const existing = await deps.store.getSubscription(userId);
  // A trial, once used, stays used.
  row.had_trial = row.had_trial || Boolean(existing?.had_trial);
  await deps.store.saveSubscription(row);
  return new Response('ok', { status: 200 });
}
