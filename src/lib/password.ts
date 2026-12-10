import type { Session, SupabaseClient } from '@supabase/supabase-js';

/**
 * Passwords (Barbara, 2026-12-10): a new account starts with a 6-digit code by email, then she
 * creates a password; after that she signs in with email + password. "Forgot your password?"
 * sends a code, then she chooses a new one. The email carries a code only (no link), so it works
 * the same in Safari and in the home-screen app.
 */
export const PASSWORD_MIN = 8;

/** Set on this tab when she asked to reset her password, so she chooses a new one after the code. */
export const NEW_PASSWORD_KEY = 'scepter.newPassword';

/** Her account has no password yet (made before passwords, or she stopped after the code). */
export function needsPassword(session: Session | null): boolean {
  return Boolean(session && session.user.user_metadata?.password_set !== true);
}

export function wantsNewPassword(): boolean {
  try {
    return sessionStorage.getItem(NEW_PASSWORD_KEY) === '1';
  } catch {
    return false;
  }
}

export function setWantsNewPassword(on: boolean) {
  try {
    if (on) sessionStorage.setItem(NEW_PASSWORD_KEY, '1');
    else sessionStorage.removeItem(NEW_PASSWORD_KEY);
  } catch {
    /* the reset still works; she just isn't asked twice */
  }
}

export type PasswordResult = { ok: true } | { ok: false; message: string };

/** Saves her password and marks the account as having one. */
export async function savePassword(client: SupabaseClient, password: string): Promise<PasswordResult> {
  if (password.length < PASSWORD_MIN) return { ok: false, message: `Please use at least ${PASSWORD_MIN} characters.` };
  const { error } = await client.auth.updateUser({ password, data: { password_set: true } });
  if (!error) {
    setWantsNewPassword(false);
    return { ok: true };
  }
  const code = (error as { code?: string }).code;
  if (code === 'weak_password') return { ok: false, message: 'That password is too easy to guess. Please try a longer one.' };
  if (code === 'same_password') return { ok: false, message: 'That’s the password you already have. Please choose a new one.' };
  console.warn('password not saved', error);
  return { ok: false, message: 'We couldn’t save your password. Please check your connection and try again.' };
}
