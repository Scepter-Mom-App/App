/**
 * Scepter's membership plans. ALL prices live here (Barbara: "all prices in one config file").
 * Change a price or switch the founding offer off, publish, and new checkouts use the new value.
 * Existing members keep the price they signed up at (Stripe keeps each subscription's price).
 *
 * Amounts are in US cents.
 */
export type PlanId = 'monthly' | 'yearly' | 'founding';

export type Plan = {
  id: PlanId;
  name: string;
  amountCents: number;
  interval: 'month' | 'year';
  trialDays: number;
  /** Offered at checkout? Turn the founding offer off by setting this to false. */
  available: boolean;
  /** One short line shown under the price. */
  note: string;
};

export const PLANS: Record<PlanId, Plan> = {
  monthly: {
    id: 'monthly',
    name: 'Monthly',
    amountCents: 999,
    interval: 'month',
    trialDays: 7,
    available: true,
    note: 'Billed monthly. Cancel anytime.',
  },
  yearly: {
    id: 'yearly',
    name: 'Yearly',
    amountCents: 3999, // Barbara, 2026-12-08. Never above $49 (a test enforces it).
    interval: 'year',
    trialDays: 7,
    available: true,
    note: 'Billed once a year. Cancel anytime.',
  },
  founding: {
    id: 'founding',
    name: 'Founding member',
    amountCents: 2999,
    interval: 'year',
    trialDays: 7,
    available: true, // Set to false to close the founding offer early. It also closes by itself after FOUNDING_LIMIT.
    note: 'Founding price, locked in for as long as you stay a member.',
  },
};

/** The founding offer closes automatically after this many founding members (Barbara, 2026-12-02). */
export const FOUNDING_LIMIT = 500;

/** Daily prayers anyone can receive before becoming a member. */
export const FREE_PRAYERS = 3;

/** Barbara's ceiling for the yearly plan. */
export const YEARLY_MAX_CENTS = 4900;

export const PLAN_ORDER: PlanId[] = ['founding', 'yearly', 'monthly'];

/** Plans offered now. Pass how many founding places remain (null if unknown: assume open). */
export function availablePlans(foundingSpotsLeft: number | null = null): Plan[] {
  return PLAN_ORDER.map((id) => PLANS[id]).filter((p) => p.available && !(p.id === 'founding' && foundingSpotsLeft !== null && foundingSpotsLeft <= 0));
}

export function isPlanId(x: unknown): x is PlanId {
  return x === 'monthly' || x === 'yearly' || x === 'founding';
}

/** A gift membership: one free year, paid once (Barbara, 2026-12-08: $39.99). */
export const GIFT = { amountCents: 3999, name: 'A year of Scepter, as a gift' } as const;

/**
 * Church sponsorship (Barbara, 2026-12-13): a church buys one-year memberships for moms, at the gift price, 5 to 200
 * at a time, paid once. Each becomes a code (one free year, no card). Not founding: never counts toward the 500.
 */
export const CHURCH = { amountCents: GIFT.amountCents, min: 5, max: 200, name: 'A year of Scepter, sponsored by your church' } as const;

/** "$9.99" / "$39" */
export function formatPrice(cents: number): string {
  return cents % 100 === 0 ? `$${cents / 100}` : `$${(cents / 100).toFixed(2)}`;
}

/** "$39.99/year" */
export function priceLine(p: Plan): string {
  return `${formatPrice(p.amountCents)}/${p.interval}`;
}

/** A yearly price per month, rounded to the cent: $39.99 → "$3.33", $29.99 → "$2.50". */
export function perMonth(p: Plan): string {
  return formatPrice(Math.round(p.amountCents / 12));
}

/**
 * What the paywall offers (Barbara, 2026-12-08): one yearly plan first, as the best value (the founding price while
 * founding places are open, otherwise the public yearly price), then monthly.
 */
export function offeredPlans(foundingSpotsLeft: number | null = null): Plan[] {
  const open = availablePlans(foundingSpotsLeft);
  const yearly = open.find((p) => p.id === 'founding') ?? open.find((p) => p.id === 'yearly');
  return [yearly, open.find((p) => p.id === 'monthly')].filter((p): p is Plan => Boolean(p));
}

/** Stripe price key: a new price (amount or interval) gets a new Stripe price; old members keep theirs. */
export function lookupKey(p: Plan): string {
  return `scepter_${p.id}_${p.amountCents}_${p.interval}`;
}

/**
 * Membership states that give access. past_due keeps access while Stripe retries the card.
 * 'gift' = a free year from a gift or church code (membership_status() in the database).
 */
export const ACCESS_STATUSES = ['trialing', 'active', 'past_due', 'gift'] as const;

export function hasAccess(status: string | null | undefined): boolean {
  return (ACCESS_STATUSES as readonly string[]).includes(status ?? '');
}

/** Can she receive a new daily prayer? Members (and trials) always; otherwise only her first few. */
export function mayReceivePrayer(status: string | null | undefined, prayersSoFar: number): boolean {
  return hasAccess(status) || prayersSoFar < FREE_PRAYERS;
}
