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
    expect(await screen.findByRole('heading', { name: 'Get a gentle reminder each morning?' })).toBeInTheDocument();
    expect(screen.getByText(/At 6:30 AM, a short note that your prayer is ready/)).toBeInTheDocument();
  });

  it('is not shown before she has a prayer', async () => {
    pushPhone();
    renderAt('/', fakeSupabase({ signedIn: true, profile: ONBOARDED }).client);
    await screen.findByText('What’s on your heart today?');
    expect(screen.queryByText('Get a gentle reminder each morning?')).toBeNull();
  });

  it('“Not now” means not again on this phone', async () => {
    pushPhone();
    const fake = fakeSupabase({ signedIn: true, profile: ONBOARDED, prayers: [row()] });
    const { unmount } = renderAt('/', fake.client);
    fireEvent.click(await screen.findByRole('button', { name: 'Not now' }));
    expect(screen.queryByText('Get a gentle reminder each morning?')).toBeNull();
    unmount();
    renderAt('/', fake.client);
    await screen.findByText(row().prayer);
    expect(screen.queryByText('Get a gentle reminder each morning?')).toBeNull();
  });

  it('“Turn on” asks the phone, saves this phone for her, and says it’s on', async () => {
    const phone = pushPhone();
    const fake = fakeSupabase({ signedIn: true, profile: ONBOARDED, prayers: [row()] });
    renderAt('/', fake.client);
    fireEvent.click(await screen.findByRole('button', { name: 'Turn on' }));
    expect(await screen.findByText('Reminders are on. See you in the morning.')).toBeInTheDocument();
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
    fireEvent.click(await screen.findByRole('button', { name: 'Turn on' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Your phone didn’t allow notifications.');
  });

  it('on iPad or iPhone in Safari, shows the home screen guide first', async () => {
    pushPhone();
    userAgent(IPAD_SAFARI, 5);
    renderAt('/', fakeSupabase({ signedIn: true, profile: ONBOARDED, prayers: [row()] }).client);
    fireEvent.click(await screen.findByRole('button', { name: 'Turn on' }));
    expect(await screen.findByRole('heading', { name: 'Add Scepter to your home screen.' })).toBeInTheDocument();
    expect(screen.getByText(/On iPhone it’s at the bottom of Safari; on iPad, at the top/)).toBeInTheDocument();
    expect(screen.getByText(/Sign in once more with the code from your email/)).toBeInTheDocument();
  });
});

describe('Settings', () => {
  it('she can change her reminder time and turn reminders on and off on this phone', async () => {
    const phone = pushPhone();
    const fake = fakeSupabase({ signedIn: true, profile: ONBOARDED });
    renderAt('/settings', fake.client);
    const time = await screen.findByLabelText('Reminder time');
    expect(time).toHaveValue('06:30');
    fireEvent.change(time, { target: { value: '07:15' } });
    await waitFor(() => expect(fake.getProfile()?.reminder_time).toBe('07:15'));

    const toggle = screen.getByRole('button', { name: /Remind me on this phone/ });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(toggle);
    await waitFor(() => expect(toggle).toHaveAttribute('aria-pressed', 'true'));
    expect(fake.pushInsert).toHaveBeenCalled();
    fireEvent.click(toggle);
    await waitFor(() => expect(toggle).toHaveAttribute('aria-pressed', 'false'));
    expect(phone.sub.unsubscribe).toHaveBeenCalled();
    expect(fake.pushDelete).toHaveBeenCalled();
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
