import type { SupabaseClient } from '@supabase/supabase-js';

/** Barbara's admin area (Milestone 10). Every call is checked by the database (is_admin). */
export type Metrics = Record<
  | 'signups_total'
  | 'signups_7d'
  | 'signups_30d'
  | 'onboarded'
  | 'trials_started'
  | 'trialing_now'
  | 'paying_monthly'
  | 'paying_yearly'
  | 'paying_founding'
  | 'cancelling'
  | 'cancelled'
  | 'gifts_sold'
  | 'gifts_redeemed'
  | 'church_codes'
  | 'church_redeemed'
  | 'code_years_active',
  number
>;

/** A prayer with every name hidden and nothing saying whose it is. */
export type SamplePrayer = {
  prayer_date: string;
  source?: 'ai' | 'fallback';
  verse_category: string;
  verse_ref: string;
  prayer: string;
  step: string;
  rating?: number | null;
  rating_note: string | null;
};

async function rpc<T>(client: SupabaseClient, fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await client.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}

export const fetchMetrics = (client: SupabaseClient) => rpc<Metrics>(client, 'admin_metrics');
/** One month's anonymous paywall count (Barbara, 2026-12-08). */
export type PaywallCount = { month: string; event: 'view' | 'checkout' | 'paid'; plan: 'none' | 'founding' | 'yearly' | 'monthly'; count: number };
export const fetchPaywall = async (client: SupabaseClient) => (await rpc<PaywallCount[] | null>(client, 'admin_paywall')) ?? [];

/** The paywall rows Barbara reads: founding counts as yearly. */
export function paywallRows(counts: PaywallCount[], month?: string): [string, number][] {
  const sum = (event: PaywallCount['event'], yearly: boolean | null) =>
    counts
      .filter((c) => (!month || c.month === month) && c.event === event)
      .filter((c) => yearly === null || (c.plan === 'monthly') !== yearly)
      .reduce((n, c) => n + c.count, 0);
  return [
    ['Saw the prices', sum('view', null)],
    ['Opened checkout, yearly', sum('checkout', true)],
    ['Opened checkout, monthly', sum('checkout', false)],
    ['Finished checkout, yearly', sum('paid', true)],
    ['Finished checkout, monthly', sum('paid', false)],
  ];
}

export const fetchAiSample = (client: SupabaseClient) => rpc<SamplePrayer[]>(client, 'admin_ai_sample', { p_days: 7, p_limit: 30 });
export const fetchNotQuite = (client: SupabaseClient) => rpc<SamplePrayer[]>(client, 'admin_not_quite', { p_days: 30 });

/** Answers to "What could we have done better?" (cancellation email). Email only if she said it's okay to write back. */
export type CancelFeedback = { answered_on: string; plan: string | null; answer: string; email: string | null };
export const fetchCancelFeedback = (client: SupabaseClient) => rpc<CancelFeedback[]>(client, 'admin_cancel_feedback');

/** Barbara's verse review: verses removed from a topic, and approved passages with the line she approved. */
export type VerseReview = { removed: Set<string>; approved: Map<string, string> };
export const verseKey = (category: string, ref: string) => `${category}|${ref}`;

export async function fetchVerseReview(client: SupabaseClient): Promise<VerseReview> {
  const [r, a] = await Promise.all([client.from('verse_removals').select('category, ref'), client.from('verse_approvals').select('ref, note')]);
  if (r.error) throw new Error(r.error.message);
  if (a.error) throw new Error(a.error.message);
  return {
    removed: new Set((r.data ?? []).map((x: { category: string; ref: string }) => verseKey(x.category, x.ref))),
    approved: new Map((a.data ?? []).map((x: { ref: string; note: string }) => [x.ref, x.note])),
  };
}

export const setVerseRemoved = (client: SupabaseClient, category: string, ref: string, removed: boolean) =>
  rpc<null>(client, 'admin_set_verse', { p_category: category, p_ref: ref, p_removed: removed });
/** Approves passages together with their "About this verse" line, as she read it. */
export const approveVerses = (client: SupabaseClient, items: { ref: string; note: string }[]) => rpc<null>(client, 'admin_approve_verses', { p_items: items });
export const unapproveVerse = (client: SupabaseClient, ref: string) => rpc<null>(client, 'admin_unapprove_verse', { p_ref: ref });

/** Admin › Safety test: the server runs every test sentence through the real safety check (its own key). */
export type SafetyTestResult = { text: string; expected: 0 | 1 | 2; got: 0 | 1 | 2; reached: boolean; ok: boolean };
export type SafetyTestReport = { results: SafetyTestResult[]; passed: number; total: number; ready: boolean; noKey: boolean };

export async function runSafetyTest(client: SupabaseClient): Promise<SafetyTestReport> {
  const { data, error } = await client.functions.invoke<SafetyTestReport>('safety-check', { body: { action: 'eval' } });
  if (error || !data || !Array.isArray(data.results)) throw error ?? new Error('no report');
  return data;
}
