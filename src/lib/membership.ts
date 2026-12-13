import type { SupabaseClient } from '@supabase/supabase-js';
import { FREE_PRAYERS, PLANS, hasAccess, isPlanId, type Plan, type PlanId } from '../../supabase/functions/_shared/plans.ts';

export type Membership = {
  /** Stripe's status, or 'gift' during a free year from a gift or church code; 'none' if neither. */
  status: string;
  /** Stripe's own status ('none' if she never subscribed): the portal is only for Stripe members. */
  stripeStatus: string;
  /** Her free year from a code, if she has one. */
  codeYear: { kind: 'gift' | 'church'; churchName: string | null; endsAt: string } | null;
  plan: Plan | null;
  trialEnd: string | null;
  periodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  hadTrial: boolean;
  /** Daily prayers she has received so far. */
  prayersUsed: number;
};

export function isMember(m: Membership | null): boolean {
  return Boolean(m && hasAccess(m.status));
}

export function freeLeft(m: Membership | null): number {
  return Math.max(0, FREE_PRAYERS - (m?.prayersUsed ?? 0));
}

export async function fetchMembership(client: SupabaseClient, userId: string): Promise<Membership> {
  const [sub, count, year] = await Promise.all([
    client
      .from('subscriptions')
      .select('status, plan, trial_end, current_period_end, cancel_at_period_end, had_trial')
      .eq('user_id', userId)
      .maybeSingle(),
    client.from('prayers').select('id', { count: 'exact', head: true }).eq('user_id', userId),
    client.from('code_memberships').select('kind, church_name, ends_at').eq('user_id', userId).maybeSingle(),
  ]);
  if (sub.error) throw sub.error;
  const r = sub.data as {
    status: string;
    plan: string | null;
    trial_end: string | null;
    current_period_end: string | null;
    cancel_at_period_end: boolean;
    had_trial: boolean;
  } | null;
  const y = year.error ? null : (year.data as { kind: 'gift' | 'church'; church_name: string | null; ends_at: string } | null);
  const codeYear = y ? { kind: y.kind, churchName: y.church_name, endsAt: y.ends_at } : null;
  const stripeStatus = r?.status ?? 'none';
  const yearActive = codeYear !== null && new Date(codeYear.endsAt).getTime() > Date.now();
  return {
    status: hasAccess(stripeStatus) ? stripeStatus : yearActive ? 'gift' : stripeStatus,
    stripeStatus,
    codeYear,
    plan: r && isPlanId(r.plan) ? PLANS[r.plan] : null,
    trialEnd: r?.trial_end ?? null,
    periodEnd: r?.current_period_end ?? null,
    cancelAtPeriodEnd: Boolean(r?.cancel_at_period_end),
    hadTrial: Boolean(r?.had_trial),
    prayersUsed: count.count ?? 0,
  };
}

const shortDate = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });

/** One plain sentence describing her membership. */
export function describeMembership(m: Membership): string {
  const plan = m.plan?.name ?? 'Membership';
  switch (m.status) {
    case 'trialing':
      return m.trialEnd
        ? m.cancelAtPeriodEnd
          ? `Free trial. It ends on ${shortDate(m.trialEnd)} and will not renew.`
          : `Free trial of the ${plan} plan. Your first payment is on ${shortDate(m.trialEnd)}.`
        : `Free trial of the ${plan} plan.`;
    case 'active':
      return m.periodEnd
        ? m.cancelAtPeriodEnd
          ? `${plan}. Canceled: your membership ends on ${shortDate(m.periodEnd)}.`
          : `${plan}. Renews on ${shortDate(m.periodEnd)}.`
        : `${plan}.`;
    case 'past_due':
      return `${plan}. Your last payment didn’t go through. Please update your card.`;
    case 'gift': {
      const y = m.codeYear;
      const from = y?.kind === 'church' && y.churchName ? `A year of Scepter from ${y.churchName}` : 'A year of Scepter, given to you';
      return y ? `${from}. It ends on ${shortDate(y.endsAt)} and never charges you.` : `${from}.`;
    }
    default: {
      const left = freeLeft(m);
      return left > 0 ? `Not a member yet. ${freeWords(left)}` : 'Not a member.';
    }
  }
}

/** Founding-member places left (null if it couldn't be checked: the server still enforces the limit). */
export async function fetchFoundingSpotsLeft(client: SupabaseClient): Promise<number | null> {
  const { data, error } = await client.rpc('founding_spots_left');
  return error ? null : Number(data ?? 0);
}

/** Was one of her years sponsored by a church? Then she continues at the regular price, never founding (Barbara, 2026-12-13). */
export async function fetchHadChurchYear(client: SupabaseClient, userId: string): Promise<boolean> {
  const { data, error } = await client.from('code_memberships').select('kind').eq('user_id', userId).maybeSingle();
  return !error && (data as { kind?: string } | null)?.kind === 'church';
}

/** "She saw the membership screen": one anonymous count (no user id). Never stops the screen. */
export async function countPaywallView(client: SupabaseClient): Promise<void> {
  try {
    await client.rpc('count_paywall_view');
  } catch {
    /* a count is never worth an error */
  }
}

async function billing(client: SupabaseClient, body: object): Promise<string> {
  const { data, error } = await client.functions.invoke<{ url?: string; error?: string }>('billing', { body });
  if (error) {
    const ctx = (error as { context?: Response }).context;
    if (ctx?.status === 503) throw new Error('Payments aren’t set up yet.');
    if (ctx?.status === 409) throw new Error('You’re already a member.');
    if (ctx?.status === 410) throw new Error('All 500 founding places have been taken. Please choose another plan.');
    throw new Error('We couldn’t reach payments just now. Please try again.');
  }
  if (!data?.url) throw new Error('We couldn’t reach payments just now. Please try again.');
  return data.url;
}

/** Sends her to Stripe's secure checkout page. */
export async function startCheckout(client: SupabaseClient, plan: PlanId): Promise<void> {
  window.location.assign(await billing(client, { action: 'checkout', plan }));
}

/** Sends her to Stripe's page to change her card or cancel. */
export async function openPortal(client: SupabaseClient): Promise<void> {
  window.location.assign(await billing(client, { action: 'portal' }));
}

/** No prayer counts shown to her (design checkpoint, 2026-12-07): gentle words instead of a number. */
export function freeWords(left: number, tail = ''): string {
  return `${left === 1 ? 'A free prayer is' : 'A few free prayers are'} still yours${tail}.`;
}

/**
 * A plan she chose from an email link (/join) before signing in waits here, on this phone, until she
 * has signed in and set up; then the front page opens membership with that plan chosen. Kept 14 days.
 */
export const PENDING_PLAN_KEY = 'scepter.pendingPlan';
const PENDING_PLAN_DAYS = 14;

export function savePendingPlan(plan: PlanId, now = Date.now()) {
  try {
    localStorage.setItem(PENDING_PLAN_KEY, JSON.stringify({ plan, at: now }));
  } catch {
    /* she can choose it on the membership page */
  }
}

export function readPendingPlan(now = Date.now()): PlanId | null {
  try {
    const raw = localStorage.getItem(PENDING_PLAN_KEY);
    if (!raw) return null;
    const { plan, at } = JSON.parse(raw) as { plan?: unknown; at?: unknown };
    if (typeof plan !== 'string' || !isPlanId(plan) || typeof at !== 'number') return null;
    if (now - at > PENDING_PLAN_DAYS * 86_400_000) return null;
    return plan;
  } catch {
    return null;
  }
}

export function clearPendingPlan() {
  try {
    localStorage.removeItem(PENDING_PLAN_KEY);
  } catch {
    /* nothing to clear */
  }
}
