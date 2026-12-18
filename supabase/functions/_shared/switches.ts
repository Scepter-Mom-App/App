/**
 * Emergency switches (Barbara, 2026-12-18; docs/incident-response-plan.md). Barbara flips them on Admin › Switches.
 * ai_off: the AI-writing functions (daily prayer, journal prompts, look-backs, wisdom) run as if there were no AI key,
 * so everything comes from the pre-written backups. Read on every request, so it takes effect at once.
 * If the switch can't be read, AI stays as it was (the switch is for emergencies, not a gate).
 */
export async function aiTurnedOff(admin: {
  from(table: string): any; // eslint-disable-line @typescript-eslint/no-explicit-any
}): Promise<boolean> {
  try {
    const { data, error } = await admin.from('app_switches').select('ai_off').eq('id', 1).maybeSingle();
    return !error && Boolean(data?.ai_off);
  } catch {
    return false;
  }
}
