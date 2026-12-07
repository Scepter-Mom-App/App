/**
 * Reminder words (Barbara, 2026-12-07): an invitation, never pressure. No guilt, no streaks, no "you missed",
 * no counts, no names (a reminder can show on a locked screen). Seven of each, so they never feel robotic.
 * Barbara reviews this list before it ships. The first of each is her own line.
 */
export const MORNING_MESSAGES = [
  'Your prayer for today is ready.',
  'Good morning. A quiet moment with God is waiting for you.',
  'Before the day gets busy, your prayer is here.',
  'Come as you are. Today’s prayer is ready.',
  'A few calm words for your morning are ready when you are.',
  'There’s a prayer waiting for you this morning.',
  'Start the day with God. Your prayer is ready.',
] as const;

export const EVENING_MESSAGES = [
  'Night prayer is ready when you are.',
  'Lay the day down. Night prayer is ready.',
  'A quiet prayer to end your day is waiting.',
  'When the house is still, night prayer is here.',
  'Rest in God’s care tonight. Night prayer is ready.',
  'Let tonight’s prayer be read over you.',
  'The day is done. Night prayer is here when you want it.',
] as const;

export type ReminderKind = 'morning' | 'evening';

/** A small stable number for a phone, so moms don't all get the same line on the same day. */
function seed(id: string): number {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
}

/**
 * Today's words for this phone. Steps through all seven, three ahead each day (3 and 7 share no factor),
 * so the same line returns only after a week and never two days running.
 */
export function pickMessage(kind: ReminderKind, phoneId: string, localDate: string): string {
  const list = kind === 'morning' ? MORNING_MESSAGES : EVENING_MESSAGES;
  const day = Math.floor(Date.parse(`${localDate}T00:00:00Z`) / 86_400_000);
  return list[(((day * 3 + seed(phoneId)) % list.length) + list.length) % list.length];
}

/** Where a tapped reminder opens: today's prayer, or night prayer. */
export function reminderUrl(kind: ReminderKind, appUrl: string): string {
  return kind === 'morning' ? appUrl : `${appUrl}night`;
}

export function reminderPayload(kind: ReminderKind, phoneId: string, localDate: string, appUrl: string): string {
  return JSON.stringify({ title: 'Scepter', body: pickMessage(kind, phoneId, localDate), url: reminderUrl(kind, appUrl), tag: `scepter-${kind}` });
}
