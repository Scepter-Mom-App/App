import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderAt } from './renderApp';
import { fakeSupabase } from './fakeSupabase';
import { NOT_A_PERSON } from '../data/disclosures';
import { WELCOME_KEY, progressIndex, readWelcome, saveWelcome } from '../lib/welcome';

const OK = {
  status: 'ok',
  prayer: {
    id: 'p1', prayer_date: '2026-12-08', categories: ['exhaustion'], verse_category: 'exhaustion', verse_ref: 'Psalm 4:8',
    verse_text: 'In peace I will both lay myself down and sleep, for you alone, LORD, make me live in safety.',
    prayer: 'Lord, thank you for rest tonight. Amen.', step: 'Drink a glass of water.', source: 'ai', celebration: false,
    saved: false, rating: null, rating_note: null,
  },
};
const NEW = { health_consent_at: null, health_consent_version: null };
const ONBOARDED = { first_name: 'Ruth', onboarded_at: '2026-12-01T00:00:00Z' };

function pushPhone() {
  let current: unknown = null;
  const sub = {
    endpoint: 'https://web.push.apple.com/abc',
    toJSON: () => ({ endpoint: 'https://web.push.apple.com/abc', keys: { p256dh: 'BPk' + 'x'.repeat(84), auth: 'authsecret123456' } }),
    unsubscribe: async () => true,
  };
  const reg = {
    pushManager: {
      getSubscription: vi.fn(async () => current),
      subscribe: vi.fn(async () => (current = sub)),
    },
  };
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { ready: Promise.resolve(reg), getRegistration: async () => reg } });
  vi.stubGlobal('PushManager', function PushManager() {});
  vi.stubGlobal('Notification', { permission: 'default', requestPermission: vi.fn(async () => 'granted') });
  return reg;
}

afterEach(() => {
  vi.unstubAllGlobals();
  // jsdom has no service worker; take the stub away again.
  delete (navigator as unknown as Record<string, unknown>).serviceWorker;
});

async function walkToHeart(user: ReturnType<typeof userEvent.setup>, agree = true) {
  await user.click(await screen.findByRole('button', { name: 'Begin' }));
  await user.type(screen.getByLabelText('Your first name'), 'Ruth');
  await user.click(screen.getByRole('button', { name: 'Continue' }));
  await user.click(await screen.findByRole('button', { name: /Hi, Ruth\./ }));
  await user.click(await screen.findByRole('button', { name: 'Skip' })); // children's names
  await user.click(await screen.findByRole('button', { name: 'Continue' })); // the promise
  if (agree) await user.click(screen.getByRole('checkbox', { name: /^I agree to Scepter keeping/ }));
  await user.click(screen.getByRole('button', { name: 'Continue' })); // her words
  if (agree) await user.click(await screen.findByRole('button', { name: 'Yes, personalize' }));
  await screen.findByRole('heading', { name: 'Ruth, what’s on your heart today?' });
}

describe('first-time welcome', () => {
  it('walks her from Begin to her first prayer, saving each answer', async () => {
    const user = userEvent.setup();
    const fake = fakeSupabase({ signedIn: true, profile: NEW, invokeResult: OK });
    renderAt('/', fake.client);

    expect(await screen.findByRole('heading', { name: 'A quiet place to pray, made for you.' })).toBeInTheDocument();
    expect(screen.getByText('Setup takes about a minute.')).toBeInTheDocument();
    expect(screen.getAllByTestId('crisis-line')[0]).toHaveTextContent('In crisis? Call or text 988');
    await user.click(screen.getByRole('button', { name: 'Begin' }));

    expect(screen.getByRole('heading', { name: 'What should we call you?' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Continue' })).toBeDisabled();
    await user.type(screen.getByLabelText('Your first name'), 'Ruth');
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    expect(fake.update).toHaveBeenCalledWith({ first_name: 'Ruth' });

    const hello = await screen.findByRole('button', { name: /Hi, Ruth\./ });
    expect(hello).toHaveTextContent('Hi, Ruth.We’re so glad you’re here.');
    await user.click(hello);

    // Her children's first names (optional), saved at once and used only inside her prayers.
    expect(await screen.findByRole('heading', { name: 'Who are your children?' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Continue' })).toBeDisabled();
    await user.type(screen.getByLabelText('Child’s first name'), ' Eli ');
    await user.click(screen.getByRole('button', { name: 'Add another child' }));
    await user.type(screen.getByLabelText('Child’s first name (2)'), 'Hannah');
    await user.click(screen.getByRole('button', { name: 'Add another child' })); // left blank: dropped
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    expect(fake.update).toHaveBeenCalledWith({ children_names: ['Eli', 'Hannah'] });

    expect(await screen.findByText(NOT_A_PERSON)).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Terms' })[0]).toHaveAttribute('href', '/terms');
    await user.click(screen.getByRole('button', { name: 'Continue' }));

    const box = screen.getByRole('checkbox', { name: /^I agree to Scepter keeping/ });
    expect(box).not.toBeChecked();
    await user.click(box);
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    expect(fake.update).toHaveBeenCalledWith({ health_consent_at: expect.any(String), health_consent_version: 'health-2026-12-02' });

    expect(await screen.findByRole('heading', { name: 'Should your prayers learn from your journal?' })).toBeInTheDocument();
    expect(screen.getByText('You can change this anytime in Settings.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Yes, personalize' }));
    expect(fake.update).toHaveBeenCalledWith({ personalization_enabled: true });

    expect(await screen.findByRole('heading', { name: 'Ruth, what’s on your heart today?' })).toBeInTheDocument();
    expect(screen.getByLabelText('Anything else on your heart? (optional)')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pray' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Exhaustion' }));
    await user.click(screen.getByRole('button', { name: 'Pray' }));

    expect(fake.update).toHaveBeenCalledWith(
      expect.objectContaining({ first_name: 'Ruth', heart_categories: ['exhaustion'], children_names: ['Eli', 'Hannah'], onboarded_at: expect.any(String) }),
    );
    expect(fake.raw.functions.invoke).toHaveBeenCalledWith('daily-prayer', expect.anything());
    const label = await screen.findByText(/Your first prayer ·/);
    expect(label).toHaveTextContent('Your first prayer · Exhaustion');
    expect(await screen.findByText('Lord, thank you for rest tonight. Amen.')).toBeInTheDocument();
    expect(screen.getByText('Written with AI, grounded in Scripture.')).toBeInTheDocument();

    // No reminders on this phone: a quiet Continue, then Today.
    await user.click(await screen.findByRole('button', { name: 'Continue' }));
    expect(await screen.findByText(/^Good (morning|afternoon|evening), Ruth\.$/)).toBeInTheDocument();
    expect(localStorage.getItem(WELCOME_KEY)).toBeNull();
  });

  it('pre-fills her name when it is known', async () => {
    const user = userEvent.setup();
    renderAt('/', fakeSupabase({ signedIn: true, profile: { ...NEW, first_name: 'Naomi' } }).client);
    await user.click(await screen.findByRole('button', { name: 'Begin' }));
    expect(screen.getByLabelText('Your first name')).toHaveValue('Naomi');
    expect(screen.getByRole('button', { name: 'Continue' })).toBeEnabled();
  });

  it('without consent: no journal question, and an invitation instead of the sentence box', async () => {
    const user = userEvent.setup();
    const fake = fakeSupabase({ signedIn: true, profile: NEW, invokeResult: OK });
    renderAt('/', fake.client);
    await walkToHeart(user, false);
    expect(fake.update).not.toHaveBeenCalledWith(expect.objectContaining({ health_consent_at: expect.any(String) }));
    expect(fake.update).not.toHaveBeenCalledWith({ personalization_enabled: true });
    expect(screen.queryByLabelText('Anything else on your heart? (optional)')).toBeNull();
    expect(screen.getByRole('link', { name: 'Read and agree' })).toBeInTheDocument();
  });

  it('picks up where she left off if she closes the app partway', async () => {
    const user = userEvent.setup();
    const fake = fakeSupabase({ signedIn: true, profile: NEW });
    const first = renderAt('/', fake.client);
    await user.click(await screen.findByRole('button', { name: 'Begin' }));
    await user.type(screen.getByLabelText('Your first name'), 'Ruth');
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    await screen.findByRole('button', { name: /Hi, Ruth\./ });
    first.unmount();

    renderAt('/', fake.client);
    expect(await screen.findByRole('button', { name: /Hi, Ruth\./ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Begin' })).toBeNull();
  });

  it('a returning mom goes straight to Today', async () => {
    renderAt('/', fakeSupabase({ signedIn: true, profile: ONBOARDED }).client);
    expect(await screen.findByText('What’s on your heart today?')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Begin' })).toBeNull();
  });

  it('a saved welcome belongs to one account only', () => {
    saveWelcome({ user: 'someone-else', step: 'heart', picked: [] });
    expect(readWelcome('00000000-0000-0000-0000-000000000001')).toBeNull();
  });

  it('shows progress as four lines', () => {
    expect(['welcome', 'name', 'hello', 'children', 'promise', 'consent', 'journal', 'heart', 'prayer'].map((s) => progressIndex(s as never))).toEqual([
      0, 1, 2, 2, 2, 2, 2, 3, 3,
    ]);
  });

  it('a save that fails shows a plain message, never a code', async () => {
    const user = userEvent.setup();
    const fake = fakeSupabase({ signedIn: true, profile: NEW });
    renderAt('/', fake.client);
    await user.click(await screen.findByRole('button', { name: 'Begin' }));
    await user.type(screen.getByLabelText('Your first name'), 'Ruth');
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    await user.click(await screen.findByRole('button', { name: /Hi, Ruth\./ }));
  await user.click(await screen.findByRole('button', { name: 'Skip' })); // children's names
    await user.click(await screen.findByRole('button', { name: 'Continue' }));
    await user.click(screen.getByRole('checkbox', { name: /^I agree to Scepter keeping/ }));
    fake.update.mockImplementationOnce(() => ({
      eq: () => ({ select: () => ({ single: async () => ({ data: null, error: { code: '42501', message: 'denied' } }), maybeSingle: async () => ({ data: null, error: null }) }) }),
    }));
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    expect(await screen.findByText('We couldn’t save that just now. Please check your connection and tap again.')).toBeInTheDocument();
    expect(screen.queryByText(/42501/)).toBeNull();
  });
});

describe('the reminder card after her first prayer', () => {
  it('“Yes, remind me” turns on the morning reminder, and Today does not ask again', async () => {
    const user = userEvent.setup();
    const reg = pushPhone();
    const fake = fakeSupabase({ signedIn: true, profile: NEW, invokeResult: OK });
    renderAt('/', fake.client);
    await walkToHeart(user);
    await user.click(screen.getByRole('button', { name: 'Exhaustion' }));
    await user.click(screen.getByRole('button', { name: 'Pray' }));
    const card = await screen.findByRole('region', { name: 'Want a gentle reminder tomorrow morning?' });
    await user.click(within(card).getByRole('button', { name: 'Yes, remind me' }));
    expect(reg.pushManager.subscribe).toHaveBeenCalled();
    expect(await screen.findByText(/Your reminder is set\./)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    await screen.findByText(/^Good (morning|afternoon|evening), Ruth\.$/);
    expect(screen.queryByText('Want a gentle reminder tomorrow morning?')).toBeNull();
  });

  it('“Not now” waits a week before asking again', async () => {
    const user = userEvent.setup();
    pushPhone();
    renderAt('/', fakeSupabase({ signedIn: true, profile: NEW, invokeResult: OK }).client);
    await walkToHeart(user);
    await user.click(screen.getByRole('button', { name: 'Exhaustion' }));
    await user.click(screen.getByRole('button', { name: 'Pray' }));
    const card = await screen.findByRole('region', { name: 'Want a gentle reminder tomorrow morning?' });
    await user.click(within(card).getByRole('button', { name: 'Not now' }));
    await screen.findByText(/^Good (morning|afternoon|evening), Ruth\.$/);
    expect(localStorage.getItem('scepter.reminderOffer')).toMatch(/^later:/);
  });
});

describe('replaying the welcome (?welcome=replay)', () => {
  it('plays it again for a set-up mom, saving nothing and writing no new prayer', async () => {
    const user = userEvent.setup();
    const fake = fakeSupabase({ signedIn: true, profile: ONBOARDED, invokeResult: OK });
    renderAt('/?welcome=replay', fake.client);
    await user.click(await screen.findByRole('button', { name: 'Begin' }));
    expect(screen.getByLabelText('Your first name')).toHaveValue('Ruth');
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    await user.click(await screen.findByRole('button', { name: /Hi, Ruth\./ }));
  await user.click(await screen.findByRole('button', { name: 'Skip' })); // children's names
    await user.click(await screen.findByRole('button', { name: 'Continue' }));
    await user.click(screen.getByRole('button', { name: 'Continue' })); // already agreed
    await user.click(await screen.findByRole('button', { name: 'Not now' }));
    await user.click(await screen.findByRole('button', { name: 'Exhaustion' }));
    await user.click(screen.getByRole('button', { name: 'Pray' }));
    expect(await screen.findByText(/Your first prayer ·/)).toBeInTheDocument();
    expect(fake.update).not.toHaveBeenCalled();
    expect(fake.raw.functions.invoke).not.toHaveBeenCalledWith('daily-prayer', expect.anything());
  });
});

describe('Settings: Your children', () => {
  it('shows her children’s names and lets her change them', async () => {
    const user = userEvent.setup();
    const fake = fakeSupabase({ signedIn: true, profile: { ...ONBOARDED, children_names: ['Eli'] } });
    renderAt('/settings', fake.client);
    expect(await screen.findByRole('heading', { name: 'Your children' })).toBeInTheDocument();
    expect(screen.getByText('Eli')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Change' }));
    expect(screen.getByLabelText('Child’s first name')).toHaveValue('Eli');
    await user.click(screen.getByRole('button', { name: 'Add another child' }));
    await user.type(screen.getByLabelText('Child’s first name (2)'), 'Hannah');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(fake.update).toHaveBeenCalledWith({ children_names: ['Eli', 'Hannah'] });
  });

  it('with none added, offers to add them', async () => {
    renderAt('/settings', fakeSupabase({ signedIn: true, profile: { ...ONBOARDED, children_names: [] } }).client);
    expect(await screen.findByText('None added.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add their names' })).toBeInTheDocument();
  });
});
