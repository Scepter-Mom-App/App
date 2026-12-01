/**
 * Public connection details for Supabase.
 *
 * These two values are PUBLIC by design: every visitor's browser receives them.
 * Data is protected by Row Level Security in the database, not by hiding these.
 * NEVER put a secret key (anything starting "sb_secret_" or a "service_role" key) here.
 *
 * Fill in after creating the Supabase project. VITE_ variables in a local .env
 * override these for development.
 */
export const SUPABASE_URL: string = import.meta.env.VITE_SUPABASE_URL ?? 'https://lbyafoqqfougapkicbpv.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY: string =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? 'sb_publishable_zXWfq6ns43z7n_wWaCR_Fg_8q30NevZ';
