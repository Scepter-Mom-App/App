import type { SupabaseClient } from '@supabase/supabase-js';
import type { Level } from './safety';

/**
 * "Send me prayers and updates by email" (Barbara, 2026-12-09): a box at sign-in, ticked to start with
 * (Barbara, 2026-12-11); if she unticks it, this phone remembers her no and shows it unticked next time.
 * Her yes is kept on this phone until she has signed in, then recorded by the server (function `email`), which adds
 * her to the MailerLite group "Members". Someone who unsubscribed is never added back.
 */
export const EMAIL_UPDATES_KEY = 'scepter.emailUpdates';
const SENT = 'sent';
const NO = 'no';

export function rememberEmailUpdates(yes: boolean) {
  try {
    if (yes) localStorage.setItem(EMAIL_UPDATES_KEY, new Date().toISOString());
    else localStorage.setItem(EMAIL_UPDATES_KEY, NO);
  } catch {
    /* private browsing: nothing to remember */
  }
}

/** A yes from this phone not yet recorded by the server. */
export function readEmailUpdates(): boolean {
  try {
    const v = localStorage.getItem(EMAIL_UPDATES_KEY);
    return Boolean(v) && v !== SENT && v !== NO;
  } catch {
    return false;
  }
}

/** How the box starts at sign-in: ticked, unless she unticked it on this phone before. */
export function emailUpdatesBoxStart(): boolean {
  try {
    return localStorage.getItem(EMAIL_UPDATES_KEY) !== NO;
  } catch {
    return true;
  }
}

/** Her yes from this phone has reached the server (so her first name can follow when she gives it). */
export function emailUpdatesSent(): boolean {
  try {
    return localStorage.getItem(EMAIL_UPDATES_KEY) === SENT;
  } catch {
    return false;
  }
}

/** agree: she ticked the box. Without it, only refreshes her first name on the list (if she agreed before). */
export async function sendEmailUpdates(client: SupabaseClient, agree: boolean): Promise<void> {
  const { error } = await client.functions.invoke('email', { body: { action: 'updates', agree } });
  if (error) throw error;
}

/** After sign-in: record a yes she gave on this phone. Kept for the next open if it doesn't reach the server. */
export async function recordPendingEmailUpdates(client: SupabaseClient): Promise<void> {
  if (!readEmailUpdates()) return;
  await sendEmailUpdates(client, true);
  try {
    localStorage.setItem(EMAIL_UPDATES_KEY, SENT);
  } catch {
    /* nothing to remember */
  }
}

export type FeedbackResult = { ok: true; level: Level } | { ok: false; reason: 'link' | 'failed' };

/** Her answer to "What could we have done better?" (the link in her cancellation email; no sign-in needed). */
export async function sendFeedback(client: SupabaseClient, token: string, answer: string, contactOk: boolean): Promise<FeedbackResult> {
  const { data, error } = await client.functions.invoke<{ ok?: boolean; level?: Level }>('email', {
    body: { action: 'feedback', token, answer, contactOk },
  });
  if (error) {
    const status = (error as { context?: { status?: number } }).context?.status;
    return { ok: false, reason: status === 404 ? 'link' : 'failed' };
  }
  return { ok: true, level: (data?.level ?? 0) as Level };
}
