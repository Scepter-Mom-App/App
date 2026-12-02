import type { SupabaseClient } from '@supabase/supabase-js';
import { fallbackLevel, type Level } from '../../supabase/functions/_shared/safety.ts';

export type { Level };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * The safety-only check on something she wrote (SAFETY AND LEGAL 1). The server decides the level;
 * if it can't be reached, clear phrases decide on her phone. The result is used only to decide
 * whether to offer help, never for anything else.
 */
export async function checkText(client: SupabaseClient, text: string, timeoutMs = 15_000): Promise<Level> {
  if (!text.trim()) return 0;
  try {
    const res = await Promise.race([client.functions.invoke<{ level: Level }>('safety-check', { body: { text } }), sleep(timeoutMs).then(() => null)]);
    const level = res && !res.error ? res.data?.level : undefined;
    if (level === 0 || level === 1 || level === 2) return level;
  } catch {
    /* fall through */
  }
  return fallbackLevel(text);
}

/** Where the support screen's "I'm safe, take me back" button returns her. */
export type SupportState = { fromCrisis: true; returnTo: string };
export type ReturnState = { safeReturn: true };

const LINE_KEY = 'scepter.supportLine';

/** Monday of this week, in her local time: the quiet line shows at most once per week. */
export function weekKey(d = new Date()): string {
  const day = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  day.setDate(day.getDate() - ((day.getDay() + 6) % 7));
  return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
}

/**
 * Should the quiet Level 1 line show for this item? Once per week: the first Level 1 item of the
 * week claims it (and keeps it if she reopens that item). Kept only on her phone.
 */
export function claimSupportLine(itemId: string, now = new Date()): boolean {
  const week = weekKey(now);
  try {
    const raw = localStorage.getItem(LINE_KEY);
    const stored = raw ? (JSON.parse(raw) as { week?: string; id?: string }) : null;
    if (stored?.week === week) return stored.id === itemId;
    localStorage.setItem(LINE_KEY, JSON.stringify({ week, id: itemId }));
  } catch {
    /* storage unavailable: show it */
  }
  return true;
}
