import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * A church's private links (Barbara, 2026-12-13), opened without signing in. The token rides in the address after "#",
 * so it is never sent to the web server or passed on to another site.
 */
export function tokenFromHash(hash: string): string | null {
  const t = new URLSearchParams(hash.replace(/^#/, '')).get('t') ?? '';
  return /^[0-9a-f]{64}$/.test(t) ? t : null;
}

export type ChurchCards = { churchName: string; expiresOn: string; codes: string[] };
export type ChurchReport = { churchName: string; expiresOn: string; total: number; redeemed: number };

const first = <T,>(data: unknown): T | null => ((Array.isArray(data) ? data[0] : data) as T | undefined) ?? null;

/** The church's codes not yet used. null if the link isn't right. */
export async function fetchChurchCards(client: SupabaseClient, token: string): Promise<ChurchCards | null> {
  const { data, error } = await client.rpc('church_cards', { p_token: token });
  if (error) throw error;
  const row = first<{ church_name: string; expires_on: string; codes: string[] | null }>(data);
  return row ? { churchName: row.church_name, expiresOn: row.expires_on, codes: row.codes ?? [] } : null;
}

/** Counts only: never who used a code. null if the link isn't right. */
export async function fetchChurchReport(client: SupabaseClient, token: string): Promise<ChurchReport | null> {
  const { data, error } = await client.rpc('church_report', { p_token: token });
  if (error) throw error;
  const row = first<{ church_name: string; expires_on: string; total: number; redeemed: number }>(data);
  return row ? { churchName: row.church_name, expiresOn: row.expires_on, total: row.total, redeemed: row.redeemed } : null;
}

/** "December 13, 2027" from "2027-12-13". */
export function longDay(ymd: string): string {
  return new Date(`${ymd.slice(0, 10)}T12:00:00`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
}

// ---------- "Sponsor a mom" counters (admin) ----------

export type Sponsorship = { paid: number; earned: number; given: number };

export async function fetchSponsorship(client: SupabaseClient): Promise<Sponsorship> {
  const { data, error } = await client.rpc('admin_sponsorship');
  if (error) throw error;
  return first<Sponsorship>(data) ?? { paid: 0, earned: 0, given: 0 };
}
