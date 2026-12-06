import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from '../config';

/** The shared Supabase client, or null until the project's details are filled in. */
export const supabase: SupabaseClient | null =
  SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY
    ? createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
        auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
      })
    : null;

/** Where the sign-in link in her email should bring her back to. */
export function authRedirectUrl(): string {
  return `${window.location.origin}${import.meta.env.BASE_URL}`;
}

/** The app's own address, ending with "/" (e.g. https://scepter-mom-app.github.io/App/). */
export function appUrl(): string {
  return `${window.location.origin}${import.meta.env.BASE_URL}`;
}
