import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { renderAt } from './renderApp';
import { fakeSupabase, USER_ID, type PrayerRowFake } from './fakeSupabase';
import { localDate } from '../lib/dates';
import { formatReminderTime } from '../lib/reminders';

const ONBOARDED = { first_name: 'Ruth', onboarded_at: '2026-12-01T00:00:00Z', heart_categories: ['exhaustion'], reminder_time: '06:30:00' };
const row = (): PrayerRowFake => ({
  id: 'p1',
  prayer_date: localDate(),
  categories: ['exhaustion'],
  verse_category: 'exhaustion',
  verse_ref: 'Psalm 4:8',
  prayer: 'Lord, thank you for rest tonight. Amen.',
  step: 'Drink a glass of water.',
  source: 'ai',
  celebration: false,
  saved: false,
  rating: null,
  rating_note: null,
});

const UA = navigator.userAgent;
const IPAD_SAFARI = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';

/** A phone that can show notifications: service worker, push and permission, all pretend. */
function pushPhone(permission: NotificationPermission = 'granted') {
  let current: { endpoint: string; toJSON: () => unknown; unsubscribe: () => Promise<boolean> } | null = null;
  const sub = {
    endpoint: 'https://web.push.apple.com/abc',
    toJSON: () => ({ endpoint: 'https://web.push.apple.com/abc', keys: { p256dh: 'BPk' + 'x'.repeat(84), auth: 'authsecret123456' } }),
    unsubscribe: vi.fn(async () => {
      current = null;
      return true;
    }),
  };
  const pushManager = {
    getSubscription: vi.fn(async () => current),
    subscribe: vi.fn(async () => {
      current = sub;
      return sub;
    }),
  };
  const reg = { pushManager };
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { ready: Promise.resolve(reg), getRegistration: async () => reg } });
  vi.stubGlobal('PushManager', function PushManager() {});
  const requestPermission = vi.fn(async () => permission);
  vi.stubGlobal('Notification', { permission: 'default', requestPermission });
  return { pushManager, requestPermission, sub };
}

function userAgent(ua: string, touch = 0) {
  Object.defineProperty(navigator, 'userAgent', { configurable: true, value: ua });
  Object.defineProperty(navigator, 'maxTouchPoints', { configurable: true, value: touch });
}

beforeEach(() => {
  userAgent(UA);
});
afterEach(() => {
  vi.unstubAllGlobals();
  // @ts-expect-error test cleanup
  delete navigator.serviceWorker;
  localStorage.clear();
});

describe('the offer after her prayer', () => {
  it('asks once, gently, with her reminder time', async () => {
    pushPhone();
    renderAt('/', fakeSupabase({ signedIn: true, profile: ONBOARDED, prayers: [row()] }).client);
    expect(await screen.findByRole('heading', { name: 'Want a gentle reminder tomorrow morning?' })).toBeInTheDocument();
    expect(screen.getByText(/At 6:30 AM, a short note that your prayer is ready/)).toBeInTheDocument();
  });

  it('is not shown before she has a prayer', async () => {
    pushPhone();
    renderAt('/', fakeSupabase({ signedIn: true, profile: ONBOARDED }).client);
    await screen.findByText('What’s on your heart today?');
    expect(screen.queryByText('Want a gentle reminder tomorrow morning?')).toBeNull();
  });

  it('“Not now” waits at least 7 days before asking again', async () => {
    pushPhone();
    const fake = fakeSupabase({ signedIn: true, profile: ONBOARDED, prayers: [row()] });
    const { unmount } = renderAt('/', fake.client);
    fireEvent.click(await screen.findByRole('button', { name: 'Not now' }));
    unmount();
    const saved = Number(localStorage.getItem('scepter.reminderOffer')!.slice(6));
    localStorage.setItem('scepter.reminderOffer', `later:${saved - 6 * 86_400_000}`); // 6 days ago
    const second = renderAt('/', fake.client);
    await screen.findByText(row().prayer);
    expect(screen.queryByText('Want a gentle reminder tomorrow morning?')).toBeNull();
    second.unmount();
    localStorage.setItem('scepter.reminderOffer', `later:${saved - 8 * 86_400_000}`); // 8 days ago
    renderAt('/', fake.client);
    expect(await screen.findByText('Want a gentle reminder tomorrow morning?')).toBeInTheDocument();
  });

  it('“Not now” hides it right away', async () => {
    pushPhone();
    const fake = fakeSupabase({ signedIn: true, profile: ONBOARDED, prayers: [row()] });
    const { unmount } = renderAt('/', fake.client);
    fireEvent.click(await screen.findByRole('button', { name: 'Not now' }));
    expect(screen.queryByText('Want a gentle reminder tomorrow morning?')).toBeNull();
    unmount();
    renderAt('/', fake.client);
    await screen.findByText(row().prayer);
    expect(screen.queryByText('Want a gentle reminder tomorrow morning?')).toBeNull();
  });

  it('“Turn on” asks the phone, saves this phone for her, and says it’s on', async () => {
    const phone = pushPhone();
    const fake = fakeSupabase({ signedIn: true, profile: ONBOARDED, prayers: [row()] });
    renderAt('/', fake.client);
    fireEvent.click(await screen.findByRole('button', { name: 'Yes, remind me' }));
    expect(await screen.findByText('Your reminder is set. See you in the morning.')).toBeInTheDocument();
    expect(phone.requestPermission).toHaveBeenCalled();
    expect(fake.invoke).toHaveBeenCalledWith('reminders', { body: { action: 'key' } });
    expect(phone.pushManager.subscribe).toHaveBeenCalledWith(expect.objectContaining({ userVisibleOnly: true }));
    expect(fake.pushInsert).toHaveBeenCalledWith({
      user_id: USER_ID,
      endpoint: 'https://web.push.apple.com/abc',
      p256dh: 'BPk' + 'x'.repeat(84),
      auth: 'authsecret123456',
    });
  });

  it('if the phone says no, explains where to allow it', async () => {
    pushPhone('denied');
    renderAt('/', fakeSupabase({ signedIn: true, profile: ONBOARDED, prayers: [row()] }).client);
    fireEvent.click(await screen.findByRole('button', { name: 'Yes, remind me' }));
    expect(await screen.findByText(/No reminders, then/)).toBeInTheDocument();
    // Her phone said no: never asked again.
    expect(localStorage.getItem('scepter.reminderOffer')).toBe('answered');
  });

  it('on iPad or iPhone in Safari, shows the home screen guide first', async () => {
    pushPhone();
    userAgent(IPAD_SAFARI, 5);
    renderAt('/', fakeSupabase({ signedIn: true, profile: ONBOARDED, prayers: [row()] }).client);
    fireEvent.click(await screen.findByRole('button', { name: 'Yes, remind me' }));
    expect(await screen.findByRole('heading', { name: 'Add Scepter to your home screen.' })).toBeInTheDocument();
    expect(screen.getByText(/On iPhone it’s at the bottom of Safari; on iPad, at the top/)).toBeInTheDocument();
    expect(screen.getByText(/Sign in once more with the code from your email/)).toBeInTheDocument();
  });
});

describe('Settings: Reminders', () => {
  it('morning: on and off, and her own time (default 7:30 AM)', async () => {
    const phone = pushPhone();
    const fake = fakeSupabase({ signedIn: true, profile: { ...ONBOARDED, reminder_time: '07:30:00' } });
    renderAt('/settings', fake.client);
    expect(await screen.findByRole('heading', { name: 'Reminders and notifications' })).toBeInTheDocument();
    expect(screen.queryByText(/Notifications are turned off for Scepter/)).toBeNull();
    const morning = screen.getByRole('button', { name: /^Morning reminder/ });
    expect(morning).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(morning);
    await waitFor(() => expect(morning).toHaveAttribute('aria-pressed', 'true'));
    expect(phone.requestPermission).toHaveBeenCalled();
    expect(fake.pushInsert).toHaveBeenCalled();

    const time = await screen.findByLabelText('Morning time');
    expect(time).toHaveValue('07:30');
    fireEvent.change(time, { target: { value: '07:15' } });
    await waitFor(() => expect(fake.getProfile()?.reminder_time).toBe('07:15'));
    fireEvent.change(time, { target: { value: '22:30' } });
    expect(await screen.findByText(/never sent after 10 PM/)).toBeInTheDocument();
    expect(fake.getProfile()?.reminder_time).toBe('07:15');

    fireEvent.click(morning);
    await waitFor(() => expect(morning).toHaveAttribute('aria-pressed', 'false'));
    // The last reminder off: this phone is removed, so nothing at all is sent.
    expect(phone.sub.unsubscribe).toHaveBeenCalled();
    expect(fake.pushDelete).toHaveBeenCalled();
    expect(fake.getProfile()?.morning_reminder).toBe(false);
  });

  it('her phone already blocked notifications: says so up front, and how to allow them', async () => {
    pushPhone('denied');
    vi.stubGlobal('Notification', { permission: 'denied', requestPermission: vi.fn(async () => 'denied') });
    renderAt('/settings', fakeSupabase({ signedIn: true, profile: ONBOARDED }).client);
    expect(await screen.findByText(/Notifications are turned off for Scepter on this phone/)).toBeInTheDocument();
    expect(screen.getByText(/allow them for Scepter in your phone’s\s+Settings/)).toBeInTheDocument();
    // Tapping a switch still can't turn it on, and the same words aren't repeated underneath.
    const morning = screen.getByRole('button', { name: /^Morning reminder/ });
    fireEvent.click(morning);
    await waitFor(() => expect(morning).not.toHaveAttribute('aria-busy', 'true'));
    expect(morning).toHaveAttribute('aria-pressed', 'false');
    expect(screen.queryByText(/didn’t allow notifications/)).toBeNull();
  });

  it('she says no at the phone prompt from Settings: the line appears', async () => {
    pushPhone('denied');
    renderAt('/settings', fakeSupabase({ signedIn: true, profile: ONBOARDED }).client);
    const morning = await screen.findByRole('button', { name: /^Morning reminder/ });
    expect(screen.queryByText(/Notifications are turned off/)).toBeNull();
    fireEvent.click(morning);
    expect(await screen.findByText(/Notifications are turned off for Scepter on this phone/)).toBeInTheDocument();
    expect(morning).toHaveAttribute('aria-pressed', 'false');
  });

  it('evening: for members; non-members are told it comes with membership', async () => {
    pushPhone();
    renderAt('/settings', fakeSupabase({ signedIn: true, profile: ONBOARDED }).client);
    expect(await screen.findByText('The evening reminder for night prayer comes with membership.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Evening reminder/ })).toBeNull();
  });

  it('a member turns the evening reminder on (default 8:30 PM) and sends herself a test', async () => {
    pushPhone();
    const fake = fakeSupabase({
      signedIn: true,
      profile: ONBOARDED,
      subscription: { status: 'trialing', plan: 'monthly', trial_end: '2027-01-01T00:00:00Z', current_period_end: '2027-01-01T00:00:00Z', cancel_at_period_end: false, had_trial: true },
    });
    renderAt('/settings', fake.client);
    const evening = await screen.findByRole('button', { name: /^Evening reminder/ });
    fireEvent.click(evening);
    await waitFor(() => expect(evening).toHaveAttribute('aria-pressed', 'true'));
    expect(fake.getProfile()?.evening_reminder).toBe(true);
    expect(screen.getByLabelText('Evening time')).toHaveValue('20:30');
    fireEvent.click(screen.getByRole('button', { name: 'Send me a test reminder' }));
    expect(await screen.findByText(/A test reminder is on its way/)).toBeInTheDocument();
    expect(fake.invoke).toHaveBeenCalledWith('reminders', { body: { action: 'test', kind: 'morning' } });
  });

  it('in Safari on iPad, points to the home screen guide instead', async () => {
    pushPhone();
    userAgent(IPAD_SAFARI, 5);
    renderAt('/settings', fakeSupabase({ signedIn: true, profile: ONBOARDED }).client);
    expect(await screen.findByRole('link', { name: 'Add Scepter to your home screen' })).toHaveAttribute('href', '/home-screen');
  });
});

describe('reminder time', () => {
  it('reads naturally', () => {
    expect(formatReminderTime('06:30:00')).toBe('6:30 AM');
    expect(formatReminderTime('12:05')).toBe('12:05 PM');
    expect(formatReminderTime('00:00')).toBe('12:00 AM');
    expect(formatReminderTime('21:45')).toBe('9:45 PM');
  });
});
