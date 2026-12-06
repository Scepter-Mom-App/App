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
    amountCents: 499,
    interval: 'month',
    trialDays: 7,
    available: true,
    note: 'Billed monthly. Cancel anytime.',
  },
  yearly: {
    id: 'yearly',
    name: 'Yearly',
    amountCents: 3900, // Barbara may raise this to $49. Never above that (a test enforces it).
    interval: 'year',
    trialDays: 7,
    available: true,
    note: 'Billed once a year. Cancel anytime.',
  },
  founding: {
    id: 'founding',
    name: 'Founding member',
    amountCents: 3000,
    interval: 'year',
    trialDays: 7,
    available: true, // Set to false to close the founding offer early. It also closes by itself after FOUNDING_LIMIT.
    note: 'For our first 500 members. Locked in at this price for as long as you stay a member.',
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

/** A gift membership: one free year, paid once (Barbara: $39). */
export const GIFT = { amountCents: 3900, name: 'A year of Scepter, as a gift' } as const;

/** "$4.99" / "$39" */
export function formatPrice(cents: number): string {
  return cents % 100 === 0 ? `$${cents / 100}` : `$${(cents / 100).toFixed(2)}`;
}

export function priceLine(p: Plan): string {
  return `${formatPrice(p.amountCents)} a ${p.interval}`;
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
