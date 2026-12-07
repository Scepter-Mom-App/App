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
export const fetchAiSample = (client: SupabaseClient) => rpc<SamplePrayer[]>(client, 'admin_ai_sample', { p_days: 7, p_limit: 30 });
export const fetchNotQuite = (client: SupabaseClient) => rpc<SamplePrayer[]>(client, 'admin_not_quite', { p_days: 30 });

export type VerseReview = { removed: Set<string>; approved: Map<string, string> };
export const verseKey = (category: string, ref: string) => `${category}|${ref}`;

export async function fetchVerseReview(client: SupabaseClient): Promise<VerseReview> {
  const [r, a] = await Promise.all([
    client.from('verse_removals').select('category, ref'),
    client.from('verse_category_approvals').select('category, approved_at'),
  ]);
  if (r.error) throw new Error(r.error.message);
  if (a.error) throw new Error(a.error.message);
  return {
    removed: new Set((r.data ?? []).map((x: { category: string; ref: string }) => verseKey(x.category, x.ref))),
    approved: new Map((a.data ?? []).map((x: { category: string; approved_at: string }) => [x.category, x.approved_at])),
  };
}

export const setVerseRemoved = (client: SupabaseClient, category: string, ref: string, removed: boolean) =>
  rpc<null>(client, 'admin_set_verse', { p_category: category, p_ref: ref, p_removed: removed });
export const setCategoryApproved = (client: SupabaseClient, category: string, approved: boolean) =>
  rpc<null>(client, 'admin_approve_category', { p_category: category, p_approved: approved });
