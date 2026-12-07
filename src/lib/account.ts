import type { SupabaseClient } from '@supabase/supabase-js';
import { errorDetail } from './errors';

/**
 * Deletes her account and everything in it (Milestone 10). The server ends any membership in Stripe first
 * (no refund), then deletes her sign-in, which removes every row of her data. Then this phone forgets her.
 */
export async function deleteAccount(client: SupabaseClient): Promise<void> {
  const { error } = await client.functions.invoke('account', { body: { action: 'delete' } });
  if (error) throw new Error(`We couldn’t delete your account just now. Please try again in a moment. (${errorDetail(error)})`);
  await forgetThisPhone();
  await client.auth.signOut({ scope: 'local' }).catch(() => {});
}

/** Her preferences on this phone, and its reminder (the server copy is already gone). */
async function forgetThisPhone(): Promise<void> {
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith('scepter.')) localStorage.removeItem(k);
    for (const k of Object.keys(sessionStorage)) if (k.startsWith('scepter.')) sessionStorage.removeItem(k);
  } catch {
    // Private mode: nothing stored.
  }
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    const sub = await reg?.pushManager?.getSubscription();
    await sub?.unsubscribe();
  } catch {
    // No reminders on this phone.
  }
}
