/**
 * Gentle reminders on this phone (Milestone 9; morning + evening, Barbara 2026-12-07). Offered after her
 * first daily prayer ("Want a gentle reminder tomorrow morning?"), never on first open. "Not now" waits at
 * least 7 days before asking again. The phone's permission prompt shows only after she says yes. On iPhone
 * and iPad, notifications work only once Scepter is on the home screen, so she sees the short guide instead.
 * Which reminders and when are saved on her account (profiles); each phone needs her permission.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { deviceTimeZone } from './profile';

const OFFER_KEY = 'scepter.reminderOffer'; // "answered", or "later:<time>" after Not now
export const SNOOZE_DAYS = 7;

export function pushSupported(): boolean {
  return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

export function isAppleMobile(): boolean {
  if (typeof navigator === 'undefined') return false;
  // iPadOS says "Macintosh"; touch gives it away.
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
}

export function isInstalled(): boolean {
  if (typeof window === 'undefined') return false;
  const standalone = (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return standalone || (typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches);
}

/** iPhone/iPad in Safari: reminders need Scepter on the home screen first. */
export function needsHomeScreen(): boolean {
  return isAppleMobile() && !isInstalled();
}

/** May we offer reminders now? Not after she said yes (or her phone said no), and not within 7 days of "Not now". */
export function offerDue(now = Date.now()): boolean {
  try {
    const v = localStorage.getItem(OFFER_KEY);
    if (v === 'answered') return false;
    const later = v?.startsWith('later:') ? Number(v.slice(6)) : NaN;
    return !(later && now - later < SNOOZE_DAYS * 86_400_000);
  } catch {
    return true;
  }
}

export function answerOffer(): void {
  try {
    localStorage.setItem(OFFER_KEY, 'answered');
  } catch {
    /* private mode */
  }
}

/** "Not now": ask again no sooner than 7 days from now. */
export function offerLater(now = Date.now()): void {
  try {
    localStorage.setItem(OFFER_KEY, `later:${now}`);
  } catch {
    /* private mode */
  }
}

function keyBytes(b64url: string): Uint8Array<ArrayBuffer> {
  const b64 = b64url.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64url.length + 3) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function currentSubscription(): Promise<PushSubscription | null> {
  if (!pushSupported()) return null;
  const reg = await navigator.serviceWorker.getRegistration();
  return (await reg?.pushManager.getSubscription()) ?? null;
}

/** Are reminders on for this phone? */
export async function remindersOn(): Promise<boolean> {
  try {
    return (await currentSubscription()) !== null && Notification.permission === 'granted';
  } catch {
    return false;
  }
}

/** Has this phone already blocked notifications for Scepter? Then only the phone's own Settings can allow them. */
export function notificationsBlocked(): boolean {
  try {
    return pushSupported() && Notification.permission === 'denied';
  } catch {
    return false;
  }
}

export type TurnOnResult = 'on' | 'home-screen' | 'denied' | 'unsupported' | 'error';

/** Asks the phone for permission, then saves this phone's push address to her account. */
export async function turnOnReminders(client: SupabaseClient, userId: string): Promise<TurnOnResult> {
  if (needsHomeScreen()) return 'home-screen';
  if (!pushSupported()) return 'unsupported';
  try {
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      // Her phone said no: stop completely, and don't ask again.
      answerOffer();
      await turnOffReminders(client).catch(() => {});
      return 'denied';
    }
    const { data, error } = await client.functions.invoke<{ publicKey: string }>('reminders', { body: { action: 'key' } });
    if (error || !data?.publicKey) return 'error';
    const reg = await navigator.serviceWorker.ready;
    const sub =
      (await reg.pushManager.getSubscription()) ??
      (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(data.publicKey) }));
    const j = sub.toJSON();
    if (!j.endpoint || !j.keys?.p256dh || !j.keys?.auth) return 'error';
    // Replace any older copy of this phone's address, then save it (no upsert: see CLAUDE.md).
    await client.from('push_subscriptions').delete().eq('endpoint', j.endpoint);
    const ins = await client.from('push_subscriptions').insert({ user_id: userId, endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth });
    if (ins.error) return 'error';
    // Her time zone may have changed since onboarding; reminders follow the phone's clock.
    await client.from('profiles').update({ timezone: deviceTimeZone() }).eq('id', userId);
    return 'on';
  } catch {
    return 'error';
  }
}

export async function turnOffReminders(client: SupabaseClient): Promise<void> {
  const sub = await currentSubscription();
  if (!sub) return;
  await client.from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
  await sub.unsubscribe().catch(() => false);
}

export type ReminderKind = 'morning' | 'evening';

/** Turns one reminder on or off for her account. Turning one on asks this phone for permission if needed;
 * turning the last one off removes this phone, so nothing is sent at all. */
export async function setReminder(
  client: SupabaseClient,
  userId: string,
  kind: ReminderKind,
  on: boolean,
  other: boolean,
): Promise<TurnOnResult | 'off'> {
  if (on && !(await remindersOn())) {
    const r = await turnOnReminders(client, userId);
    if (r !== 'on') return r;
  }
  const { error } = await client
    .from('profiles')
    .update(kind === 'morning' ? { morning_reminder: on } : { evening_reminder: on })
    .eq('id', userId);
  if (error) return 'error';
  if (!on && !other) await turnOffReminders(client).catch(() => {});
  return on ? 'on' : 'off';
}

export async function saveReminderTime(client: SupabaseClient, userId: string, kind: ReminderKind, time: string): Promise<boolean> {
  const { error } = await client
    .from('profiles')
    .update(kind === 'morning' ? { reminder_time: time, timezone: deviceTimeZone() } : { evening_reminder_time: time, timezone: deviceTimeZone() })
    .eq('id', userId);
  return !error;
}

/** "Send me a test reminder": one right away to each of her phones. */
export async function sendTestReminder(client: SupabaseClient, kind: ReminderKind): Promise<number | null> {
  const { data, error } = await client.functions.invoke<{ sent: number }>('reminders', { body: { action: 'test', kind } });
  return error || !data ? null : data.sent;
}

export const DEFAULT_MORNING = '07:30';
export const DEFAULT_EVENING = '20:30';

/** "07:30:00" → "7:30 AM" */
export function formatReminderTime(t: string | null | undefined): string {
  const [h, m] = (t ?? DEFAULT_MORNING).split(':').map(Number);
  const hour = ((h + 11) % 12) + 1;
  return `${hour}:${String(m ?? 0).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}
