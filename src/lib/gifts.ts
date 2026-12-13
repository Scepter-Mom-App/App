import type { SupabaseClient } from '@supabase/supabase-js';

/** A code she opened before signing in waits here until she's ready (this phone only). */
export const PENDING_CODE_KEY = 'scepter.pendingCode';

export type RedeemResult = 'ok' | 'invalid' | 'used' | 'expired' | 'member' | 'too_many' | 'signed_out';

/** "k7qx2 mp4rw" → "K7QX2-MP4RW" (as she types). */
export function formatCode(raw: string): string {
  const s = raw.toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 10);
  return s.length > 5 ? `${s.slice(0, 5)}-${s.slice(5)}` : s;
}

export function isCompleteCode(code: string): boolean {
  return /^[0-9A-Z]{5}-[0-9A-Z]{5}$/.test(code);
}

export function savePendingCode(code: string) {
  try {
    localStorage.setItem(PENDING_CODE_KEY, code);
  } catch {
    /* she can type it again */
  }
}

export function readPendingCode(): string | null {
  try {
    return localStorage.getItem(PENDING_CODE_KEY);
  } catch {
    return null;
  }
}

export function clearPendingCode() {
  try {
    localStorage.removeItem(PENDING_CODE_KEY);
  } catch {
    /* nothing to clear */
  }
}

export async function redeemCode(client: SupabaseClient, code: string): Promise<RedeemResult> {
  const { data, error } = await client.rpc('redeem_code', { p_code: code });
  if (error) throw error;
  return data as RedeemResult;
}

/** What she reads after trying a code. Kind and plain; never blames her. */
export const REDEEM_MESSAGES: Record<Exclude<RedeemResult, 'ok'>, string> = {
  invalid: 'That code doesn’t look right. Please check each letter and try again.',
  used: 'This code has already been used. If you think that’s a mistake, please ask the person who gave it to you.',
  expired: 'This code’s time has passed. Please ask the church that gave it to you for a new one.',
  member:
    'You already have a membership, so we kept this code for you. Nothing has changed with your billing. You can pass it on to another mom, or use it after your membership ends.',
  too_many: 'That’s a lot of tries for one day. Please wait until tomorrow and try again.',
  signed_out: 'Please sign in first, then enter your code.',
};

async function gift<T>(client: SupabaseClient, body: object): Promise<{ status: number; data: T | null }> {
  const { data, error } = await client.functions.invoke<T>('gift', { body });
  if (error) {
    const ctx = (error as { context?: Response }).context;
    return { status: ctx?.status ?? 0, data: null };
  }
  return { status: 200, data: data ?? null };
}

/** Sends the giver to Stripe's secure checkout page. No account needed. */
export async function startGiftCheckout(client: SupabaseClient, recipientName: string, message: string): Promise<void> {
  const { status, data } = await gift<{ url?: string }>(client, { action: 'checkout', recipientName, message });
  if (status === 503) throw new Error('Gifts aren’t set up yet.');
  if (!data?.url) throw new Error('We couldn’t reach payments just now. Please try again.');
  window.location.assign(data.url);
}

export type GiftCard = { code: string; recipientName: string | null; message: string | null };

/** The gift card after payment. null while Stripe is still confirming. */
export async function fetchGiftCard(client: SupabaseClient, sessionId: string): Promise<GiftCard | null> {
  const r = await client.functions.invoke<GiftCard & { pending?: boolean }>('gift', { body: { action: 'card', sessionId } });
  if (r.error) throw new Error('not found');
  return r.data && !r.data.pending && r.data.code ? { code: r.data.code, recipientName: r.data.recipientName, message: r.data.message } : null;
}

// ---------- Barbara's admin page ----------

export type ChurchBatch = {
  id: string;
  church_name: string;
  expires_on: string;
  created_at: string;
  total: number;
  used: number;
  /** Bought by a church on /churches (null: made by hand on /admin/codes). */
  paid_cents: number | null;
  contact_name: string | null;
  contact_email: string | null;
  /** Barbara's "sponsor a mom" codes. */
  sponsored: boolean;
};

export async function isAdmin(client: SupabaseClient): Promise<boolean> {
  const { data, error } = await client.rpc('is_admin');
  return !error && data === true;
}

export async function listChurchBatches(client: SupabaseClient): Promise<ChurchBatch[]> {
  const { data, error } = await client.rpc('church_batches');
  if (error) throw error;
  return (data ?? []) as ChurchBatch[];
}

export async function createChurchCodes(client: SupabaseClient, church: string, count: number, expiresOn: string, sponsored = false): Promise<string> {
  const { data, error } = await client.rpc('create_church_codes', { p_church: church, p_count: count, p_expires: expiresOn, p_sponsored: sponsored });
  if (error) throw error;
  return data as string;
}

export async function batchCodes(client: SupabaseClient, batchId: string): Promise<{ code: string; redeemed: boolean }[]> {
  const { data, error } = await client.rpc('batch_codes', { p_batch: batchId });
  if (error) throw error;
  return (data ?? []) as { code: string; redeemed: boolean }[];
}

export async function giftCounts(client: SupabaseClient): Promise<{ sold: number; redeemed: number }> {
  const { data, error } = await client.rpc('gift_counts');
  if (error) throw error;
  const row = (Array.isArray(data) ? data[0] : data) as { sold: number; redeemed: number } | undefined;
  return row ?? { sold: 0, redeemed: 0 };
}
