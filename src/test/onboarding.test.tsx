import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderAt } from './renderApp';
import { fakeSupabase } from './fakeSupabase';

async function walkToLastStep(user: ReturnType<typeof userEvent.setup>) {
  await user.type(await screen.findByLabelText('Your first name'), 'Ruth');
  await user.click(screen.getByRole('button', { name: 'Continue' }));
  await user.click(screen.getByRole('button', { name: 'Exhaustion' }));
  await user.click(screen.getByRole('button', { name: 'Gratitude' }));
  await user.click(screen.getByRole('button', { name: 'Continue' }));
  await user.type(screen.getByLabelText('Child’s first name'), 'Eli');
  await user.click(screen.getByRole('button', { name: 'Add another child' }));
  await user.type(screen.getByLabelText('Child’s first name (2)'), 'Naomi');
  await user.click(screen.getByRole('button', { name: 'Continue' }));
  expect(screen.getByLabelText('Reminder time')).toHaveValue('06:30');
  await user.click(screen.getByRole('button', { name: 'Continue' }));
  expect(screen.getByRole('heading', { name: 'Our promise to you.' })).toBeInTheDocument();
  // SAFETY AND LEGAL 4: said once, plainly.
  expect(screen.getByText(/Scepter is not a person, a counselor or an emergency service\./)).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Continue' }));
  expect(screen.getByRole('heading', { name: 'Your words, and how we care for them.' })).toBeInTheDocument();
  await user.click(screen.getByRole('checkbox', { name: /^I agree to Scepter keeping/ }));
  await user.click(screen.getByRole('button', { name: 'Continue' }));
  expect(screen.getByText('7')).toBeInTheDocument();
}

describe('18 and older (SAFETY AND LEGAL 3)', () => {
  it('the age box starts unticked, and no email is sent without it', async () => {
    const user = userEvent.setup();
    const fake = fakeSupabase();
    renderAt('/', fake.client);
    expect(await screen.findByRole('checkbox', { name: 'I’m 18 or older' })).not.toBeChecked();
    expect(screen.getByText('Scepter is for adults 18 and older.')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Your email'), 'ruth@example.com');
    await user.click(screen.getByRole('button', { name: 'Email me a sign-in link' }));
    expect(fake.raw.auth.signInWithOtp).not.toHaveBeenCalled();
  });

  it('“I’m not 18 yet” stops kindly, and no account is created', async () => {
    const user = userEvent.setup();
    const fake = fakeSupabase();
    renderAt('/', fake.client);
    await user.click(await screen.findByRole('button', { name: 'I’m not 18 yet' }));
    expect(screen.getByRole('heading', { name: 'Scepter is for adults 18 and older.' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Your email')).toBeNull();
    expect(fake.raw.auth.signInWithOtp).not.toHaveBeenCalled();
  });

  it('asks once anyone signed in whose age isn’t recorded yet', async () => {
    const user = userEvent.setup();
    const fake = fakeSupabase({ signedIn: true, profile: { first_name: 'Ruth', onboarded_at: '2026-12-01T00:00:00Z', age_confirmed_at: null } });
    renderAt('/', fake.client);
    expect(await screen.findByRole('heading', { name: 'One quick question.' })).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: 'I’m 18 or older' }));
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    expect(fake.update).toHaveBeenCalledWith({ age_confirmed_at: expect.any(String) });
    expect(await screen.findByText('What’s on your heart today?')).toBeInTheDocument();
  });

  it('records the age she confirmed on this phone’s sign-in screen without asking again', async () => {
    localStorage.setItem('scepter.age18', '2026-12-02T00:00:00Z');
    const fake = fakeSupabase({ signedIn: true, profile: { first_name: 'Ruth', onboarded_at: '2026-12-01T00:00:00Z', age_confirmed_at: null } });
    renderAt('/', fake.client);
    expect(await screen.findByText('What’s on your heart today?')).toBeInTheDocument();
    expect(fake.update).toHaveBeenCalledWith({ age_confirmed_at: expect.any(String) });
  });

  it('a signed-in mom who says she isn’t 18 is signed out, with the kind message', async () => {
    const user = userEvent.setup();
    const fake = fakeSupabase({ signedIn: true, profile: { first_name: 'Ruth', onboarded_at: '2026-12-01T00:00:00Z', age_confirmed_at: null } });
    renderAt('/', fake.client);
    await user.click(await screen.findByRole('button', { name: 'I’m not 18 yet' }));
    expect(fake.raw.auth.signOut).toHaveBeenCalled();
    expect(await screen.findByRole('heading', { name: 'Scepter is for adults 18 and older.' })).toBeInTheDocument();
  });
});

describe('sign in', () => {
  it('sends a magic link, then accepts the code from the email', async () => {
    const user = userEvent.setup();
    const fake = fakeSupabase();
    renderAt('/', fake.client);
    await user.type(await screen.findByLabelText('Your email'), 'ruth@example.com');
    expect(screen.getByRole('button', { name: 'Email me a sign-in link' })).toBeDisabled();
    await user.click(screen.getByRole('checkbox', { name: 'I’m 18 or older' }));
    await user.click(screen.getByRole('button', { name: 'Email me a sign-in link' }));
    expect(fake.raw.auth.signInWithOtp).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'ruth@example.com', options: expect.objectContaining({ shouldCreateUser: true }) }),
    );
    await user.type(await screen.findByLabelText('Code from the email'), '123456');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(fake.raw.auth.verifyOtp).toHaveBeenCalledWith({ email: 'ruth@example.com', token: '123456', type: 'email' });
  });

  it('keeps the send button off until the email looks real', async () => {
    renderAt('/', fakeSupabase().client);
    await userEvent.type(await screen.findByLabelText('Your email'), 'ruth@');
    expect(screen.getByRole('button', { name: 'Email me a sign-in link' })).toBeDisabled();
  });
});

describe('onboarding', () => {
  it('asks one question per screen and saves everything, with personalization on when she says yes', async () => {
    const user = userEvent.setup();
    const fake = fakeSupabase({ signedIn: true });
    renderAt('/', fake.client);
    await walkToLastStep(user);
    await user.click(screen.getByRole('button', { name: 'Yes, turn it on' }));

    expect(fake.upsert).not.toHaveBeenCalled();
    expect(fake.update).toHaveBeenCalledWith(
      expect.objectContaining({
        first_name: 'Ruth',
        heart_categories: ['exhaustion', 'gratitude'],
        children_names: ['Eli', 'Naomi'],
        reminder_time: '06:30',
        personalization_enabled: true,
        health_consent_at: expect.any(String),
        health_consent_version: 'health-2026-12-02',
      }),
    );
    // Lands on Today: wait for the question screen (after the brief "One moment…"), then check the greeting.
    expect(await screen.findByText('What’s on your heart today?')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/, Ruth\.$/);
  });

  it('leaves personalization off when she taps "Not now"', async () => {
    const user = userEvent.setup();
    const fake = fakeSupabase({ signedIn: true });
    renderAt('/', fake.client);
    await walkToLastStep(user);
    await user.click(screen.getByRole('button', { name: 'Not now' }));
    expect(fake.update).toHaveBeenCalledWith(expect.objectContaining({ personalization_enabled: false }));
  });

  it('lets her skip children and drops empty names', async () => {
    const user = userEvent.setup();
    const fake = fakeSupabase({ signedIn: true });
    renderAt('/', fake.client);
    await user.type(await screen.findByLabelText('Your first name'), 'Ruth');
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    await user.click(screen.getByRole('button', { name: 'Skip for now' }));
    await user.click(screen.getByRole('button', { name: 'Skip' }));
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    await user.click(screen.getByRole('checkbox', { name: /^I agree to Scepter keeping/ }));
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    await user.click(screen.getByRole('button', { name: 'Not now' }));
    expect(fake.update).toHaveBeenCalledWith(expect.objectContaining({ children_names: [], heart_categories: [] }));
  });

  it('health data consent: the box starts unticked; without it she finishes onboarding and still receives prayers', async () => {
    const user = userEvent.setup();
    const fake = fakeSupabase({ signedIn: true });
    renderAt('/', fake.client);
    await user.type(await screen.findByLabelText('Your first name'), 'Ruth');
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    await user.click(screen.getByRole('button', { name: 'Skip for now' }));
    await user.click(screen.getByRole('button', { name: 'Skip' }));
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    const box = screen.getByRole('checkbox', { name: /^I agree to Scepter keeping/ });
    expect(box).not.toBeChecked();
    expect(screen.getByText(/Supabase stores it securely\. Anthropic’s AI helps write your prayers/)).toBeInTheDocument();
    expect(screen.getByText(/you can still choose what’s on your heart and receive prayers/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    const row = fake.update.mock.calls.at(-1)?.[0] as Record<string, unknown>;
    expect(row).toMatchObject({ personalization_enabled: false, first_name: 'Ruth' });
    expect(row).not.toHaveProperty('health_consent_at');
    expect(await screen.findByText('What’s on your heart today?')).toBeInTheDocument();
  });

  it('will not continue without a first name', async () => {
    renderAt('/', fakeSupabase({ signedIn: true }).client);
    expect(await screen.findByRole('button', { name: 'Continue' })).toBeDisabled();
  });
});

describe('onboarding errors and reloads', () => {
  it('says calmly that saving failed, with no technical code', async () => {
    const user = userEvent.setup();
    const fake = fakeSupabase({ signedIn: true });
    renderAt('/', fake.client);
    await screen.findByLabelText('Your first name');
    const fail = async () => ({ data: null, error: { code: '42501', message: 'permission denied for table profiles' } });
    fake.update.mockImplementation(() => ({ eq: () => ({ select: () => ({ maybeSingle: fail, single: fail }) }) }));
    await walkToLastStep(user);
    await user.click(screen.getByRole('button', { name: 'Yes, turn it on' }));
    expect(await screen.findByText(/We couldn’t save that just now/)).toBeInTheDocument();
    expect(screen.queryByText(/42501|Details/)).toBeNull();
  });

  it('keeps her place and answers if the page reloads mid-way', async () => {
    const user = userEvent.setup();
    const first = renderAt('/', fakeSupabase({ signedIn: true }).client);
    await user.type(await screen.findByLabelText('Your first name'), 'Ruth');
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    first.unmount();
    renderAt('/', fakeSupabase({ signedIn: true }).client);
    expect(await screen.findByRole('heading', { name: 'What’s on your heart today?' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByLabelText('Your first name')).toHaveValue('Ruth');
  });
});

describe('onboarding save safety net', () => {
  it('creates the profile with a plain insert if the row is somehow missing', async () => {
    const user = userEvent.setup();
    const fake = fakeSupabase({ signedIn: true });
    renderAt('/', fake.client);
    await screen.findByLabelText('Your first name');
    const empty = async () => ({ data: null, error: null });
    fake.update.mockImplementation(() => ({ eq: () => ({ select: () => ({ maybeSingle: empty, single: empty }) }) }));
    await walkToLastStep(user);
    await user.click(screen.getByRole('button', { name: 'Not now' }));
    expect(fake.insert).toHaveBeenCalledWith(expect.objectContaining({ first_name: 'Ruth' }));
    expect(fake.upsert).not.toHaveBeenCalled();
  });
});

describe('settings', () => {
  it('turns personalization on and off', async () => {
    const user = userEvent.setup();
    const fake = fakeSupabase({ signedIn: true, profile: { first_name: 'Ruth', onboarded_at: '2026-12-01T00:00:00Z' } });
    renderAt('/settings', fake.client);
    const toggle = await screen.findByRole('button', { name: /Shape my prayers with my journal/ });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await user.click(toggle);
    expect(fake.update).toHaveBeenCalledWith({ personalization_enabled: true });
    expect(await screen.findByRole('button', { name: /Shape my prayers/ })).toHaveAttribute('aria-pressed', 'true');
  });

  it('is linked from the top of the screen once she is set up', async () => {
    renderAt('/', fakeSupabase({ signedIn: true, profile: { first_name: 'Ruth', onboarded_at: '2026-12-01T00:00:00Z' } }).client);
    expect(await screen.findByRole('link', { name: 'Settings' })).toHaveAttribute('href', '/settings');
  });

  it('sends signed-out visitors back to sign in', async () => {
    renderAt('/settings', fakeSupabase().client);
    expect(await screen.findByLabelText('Your email')).toBeInTheDocument();
  });
});

describe('health data consent after onboarding (SAFETY AND LEGAL 2)', () => {
  const NO_CONSENT = { first_name: 'Ruth', onboarded_at: '2026-12-01T00:00:00Z', health_consent_at: null, health_consent_version: null };

  it('without consent, today’s prayer has no sentence box, just an invitation', async () => {
    renderAt('/', fakeSupabase({ signedIn: true, profile: NO_CONSENT }).client);
    expect(await screen.findByText('What’s on your heart today?')).toBeInTheDocument();
    expect(screen.queryByLabelText('Anything else on your heart? (optional)')).toBeNull();
    expect(screen.getByRole('link', { name: 'Read and agree' })).toHaveAttribute('href', '/consent');
    expect(screen.getByRole('button', { name: 'Pray with me' })).toBeEnabled();
  });

  it('she can agree later, which records the date and version', async () => {
    const user = userEvent.setup();
    const fake = fakeSupabase({ signedIn: true, profile: NO_CONSENT });
    renderAt('/', fake.client);
    await user.click(await screen.findByRole('link', { name: 'Read and agree' }));
    expect(screen.getByRole('button', { name: 'I agree' })).toBeDisabled();
    await user.click(screen.getByRole('checkbox', { name: /^I agree to Scepter keeping/ }));
    await user.click(screen.getByRole('button', { name: 'I agree' }));
    expect(fake.update).toHaveBeenCalledWith({ health_consent_at: expect.any(String), health_consent_version: 'health-2026-12-02' });
    expect(await screen.findByLabelText('Anything else on your heart? (optional)')).toBeInTheDocument();
  });

  it('she can withdraw in Settings, and choose to delete her journal and typed words', async () => {
    const user = userEvent.setup();
    const fake = fakeSupabase({ signedIn: true, profile: { first_name: 'Ruth', onboarded_at: '2026-12-01T00:00:00Z' } });
    renderAt('/settings', fake.client);
    await user.click(await screen.findByRole('button', { name: 'Withdraw my agreement' }));
    await user.click(screen.getByRole('button', { name: 'Withdraw and delete my journal and typed words' }));
    expect(fake.journalDelete).toHaveBeenCalled();
    expect(fake.prayerUpdate).toHaveBeenCalledWith({ answered_note: null, rating_note: null });
    expect(fake.update).toHaveBeenCalledWith({ health_consent_at: null, health_consent_version: null, personalization_enabled: false });
    expect(await screen.findByText(/journal and typed words are deleted/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Read and agree' })).toBeInTheDocument();
  });

  it('she can withdraw and keep her journal to read', async () => {
    const user = userEvent.setup();
    const fake = fakeSupabase({ signedIn: true, profile: { first_name: 'Ruth', onboarded_at: '2026-12-01T00:00:00Z' } });
    renderAt('/settings', fake.client);
    await user.click(await screen.findByRole('button', { name: 'Withdraw my agreement' }));
    await user.click(screen.getByRole('button', { name: 'Withdraw, but keep my journal to read' }));
    expect(fake.journalDelete).not.toHaveBeenCalled();
    expect(await screen.findByText(/Your journal is kept, read only/)).toBeInTheDocument();
  });
});
