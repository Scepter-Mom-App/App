import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Emergency switches (Barbara, 2026-12-18; docs/incident-response-plan.md), flipped on Admin › Switches.
 * The app reads them when it opens and when she comes back to it. If they can't be read, the app carries on as usual.
 */
export type Switches = { ai_off: boolean; maintenance: boolean };
export type SwitchName = keyof Switches;

export async function fetchSwitches(client: SupabaseClient): Promise<Switches | null> {
  try {
    const { data, error } = await client.from('app_switches').select('ai_off, maintenance').eq('id', 1).maybeSingle();
    if (error || !data) return null;
    return { ai_off: Boolean(data.ai_off), maintenance: Boolean(data.maintenance) };
  } catch {
    return null;
  }
}

export async function setSwitch(client: SupabaseClient, name: SwitchName, on: boolean): Promise<void> {
  const { error } = await client.rpc('admin_set_switch', { p_name: name, p_on: on });
  if (error) throw error;
}

/** Ends every sign-in session (hers too). Returns how many were ended. */
export async function signOutEveryone(client: SupabaseClient): Promise<number> {
  const { data, error } = await client.rpc('admin_sign_out_everyone');
  if (error) throw error;
  return Number(data) || 0;
}

/**
 * Pages that stay open during maintenance: help, the legal pages, the admin area (so the switch can be turned off),
 * and sign-in at /?team (type the code from the email; the link would land on the "back soon" page).
 */
export function openDuringMaintenance(pathname: string, search: string): boolean {
  if (pathname === '/' && new URLSearchParams(search).has('team')) return true;
  return ['/support', '/safety', '/terms', '/privacy'].includes(pathname) || pathname === '/admin' || pathname.startsWith('/admin/');
}
