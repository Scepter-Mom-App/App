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
  await user.click(screen.getByRole('button', { name: 'Continue' }));
  expect(screen.getByText('6')).toBeInTheDocument();
}

describe('sign in', () => {
  it('sends a magic link, then accepts the code from the email', async () => {
    const user = userEvent.setup();
    const fake = fakeSupabase();
    renderAt('/', fake.client);
    await user.type(await screen.findByLabelText('Your email'), 'ruth@example.com');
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
    await user.click(screen.getByRole('button', { name: 'Not now' }));
    expect(fake.update).toHaveBeenCalledWith(expect.objectContaining({ children_names: [], heart_categories: [] }));
  });

  it('will not continue without a first name', async () => {
    renderAt('/', fakeSupabase({ signedIn: true }).client);
    expect(await screen.findByRole('button', { name: 'Continue' })).toBeDisabled();
  });
});

describe('onboarding errors and reloads', () => {
  it('shows a short technical code when saving fails', async () => {
    const user = userEvent.setup();
    const fake = fakeSupabase({ signedIn: true });
    renderAt('/', fake.client);
    await screen.findByLabelText('Your first name');
    const fail = async () => ({ data: null, error: { code: '42501', message: 'permission denied for table profiles' } });
    fake.update.mockImplementation(() => ({ eq: () => ({ select: () => ({ maybeSingle: fail, single: fail }) }) }));
    await walkToLastStep(user);
    await user.click(screen.getByRole('button', { name: 'Yes, turn it on' }));
    expect(await screen.findByText('Details: 42501 permission denied for table profiles')).toBeInTheDocument();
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
