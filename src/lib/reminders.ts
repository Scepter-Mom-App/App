/**
 * Morning reminders on this phone (Milestone 9, Barbara 2026-12-06): offered once after her first prayer,
 * every day at her reminder time, off anytime in Settings. On iPhone and iPad, notifications work only
 * once Scepter is on the home screen, so she sees the short guide first.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { deviceTimeZone } from './profile';

const OFFER_KEY = 'scepter.reminderOffer'; // "answered" once she taps Turn on or Not now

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

export function offerAnswered(): boolean {
  try {
    return localStorage.getItem(OFFER_KEY) === 'answered';
  } catch {
    return false;
  }
}

export function answerOffer(): void {
  try {
    localStorage.setItem(OFFER_KEY, 'answered');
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

export type TurnOnResult = 'on' | 'home-screen' | 'denied' | 'unsupported' | 'error';

/** Asks the phone for permission, then saves this phone's push address to her account. */
export async function turnOnReminders(client: SupabaseClient, userId: string): Promise<TurnOnResult> {
  if (needsHomeScreen()) return 'home-screen';
  if (!pushSupported()) return 'unsupported';
  try {
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') return 'denied';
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

/** "06:30:00" → "6:30 AM" */
export function formatReminderTime(t: string | null | undefined): string {
  const [h, m] = (t ?? '06:30').split(':').map(Number);
  const hour = ((h + 11) % 12) + 1;
  return `${hour}:${String(m ?? 0).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}
