import { describe, expect, it } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderAt } from './renderApp';
import { fakeSupabase } from './fakeSupabase';

describe('18 and older (SAFETY AND LEGAL 3)', () => {
  it('the age box starts unticked, and no email is sent without it', async () => {
    const user = userEvent.setup();
    const fake = fakeSupabase();
    renderAt('/', fake.client);
    expect(await screen.findByRole('checkbox', { name: 'I’m 18 or older' })).not.toBeChecked();
    expect(screen.getByText('Scepter is for adults 18 and older.')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Your email'), 'ruth@example.com');
    await user.click(screen.getByRole('button', { name: 'Email me a code' }));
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

describe('sign in (passwords, Barbara 2026-12-10)', () => {
  it('a new mom: email and 18+ → a code by email → Continue → create her password', async () => {
    const user = userEvent.setup();
    const fake = fakeSupabase();
    const { unmount } = renderAt('/', fake.client);
    await user.type(await screen.findByLabelText('Your email'), 'ruth@example.com');
    expect(screen.getByRole('button', { name: 'Email me a code' })).toBeDisabled();
    await user.click(screen.getByRole('checkbox', { name: 'I’m 18 or older' }));
    await user.click(screen.getByRole('button', { name: 'Email me a code' }));
    expect(fake.raw.auth.signInWithOtp).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'ruth@example.com', options: expect.objectContaining({ shouldCreateUser: true }) }),
    );
    await user.type(await screen.findByLabelText('Code from the email'), '123456');
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    expect(fake.raw.auth.verifyOtp).toHaveBeenCalledWith({ email: 'ruth@example.com', token: '123456', type: 'email' });
    unmount();

    // Signed in by the code, no password yet: she creates one before anything else.
    const signedIn = fakeSupabase({ signedIn: true, passwordSet: false });
    renderAt('/', signedIn.client);
    expect(await screen.findByRole('heading', { name: 'Create your password.' })).toBeInTheDocument();
    const save = screen.getByRole('button', { name: 'Save my password' });
    await user.type(screen.getByLabelText('Password'), 'short');
    expect(save).toBeDisabled(); // at least 8 characters
    expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'password');
    await user.click(screen.getByRole('checkbox', { name: 'Show password' }));
    expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'text');
    await user.type(screen.getByLabelText('Password'), 'andsweet');
    await user.click(save);
    expect(signedIn.raw.auth.updateUser).toHaveBeenCalledWith({ password: 'shortandsweet', data: { password_set: true } });
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Create your password.' })).toBeNull());
  });

  it('a returning mom signs in with email and password, no email sent', async () => {
    localStorage.setItem('scepter.age18', '2026-12-02T00:00:00Z'); // she signed up on this phone
    const user = userEvent.setup();
    const fake = fakeSupabase();
    renderAt('/', fake.client);
    expect(await screen.findByText('Welcome back')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Your email'), 'ruth@example.com');
    await user.type(screen.getByLabelText('Password'), 'shortandsweet');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(fake.raw.auth.signInWithPassword).toHaveBeenCalledWith({ email: 'ruth@example.com', password: 'shortandsweet' });
    expect(fake.raw.auth.signInWithOtp).not.toHaveBeenCalled();
  });

  it('a wrong password says so kindly and points to “Forgot your password?”', async () => {
    localStorage.setItem('scepter.age18', '2026-12-02T00:00:00Z');
    const user = userEvent.setup();
    const fake = fakeSupabase();
    fake.raw.auth.signInWithPassword.mockResolvedValueOnce({ error: { status: 400 } });
    renderAt('/', fake.client);
    await user.type(await screen.findByLabelText('Your email'), 'ruth@example.com');
    await user.type(screen.getByLabelText('Password'), 'wrongpass');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('That email and password don’t match');
  });

  it('forgot password: a code (no new account), then she chooses a new password', async () => {
    localStorage.setItem('scepter.age18', '2026-12-02T00:00:00Z');
    const user = userEvent.setup();
    const fake = fakeSupabase();
    const { unmount } = renderAt('/', fake.client);
    await user.click(await screen.findByRole('button', { name: 'Forgot your password?' }));
    await user.type(screen.getByLabelText('Your email'), 'ruth@example.com');
    await user.click(screen.getByRole('button', { name: 'Email me a code' }));
    expect(fake.raw.auth.signInWithOtp).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'ruth@example.com', options: expect.objectContaining({ shouldCreateUser: false }) }),
    );
    expect(await screen.findByRole('heading', { name: 'If there’s an account for this email, we sent it a code.' })).toBeInTheDocument();
    await user.type(screen.getByLabelText('Code from the email'), '654321');
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    expect(sessionStorage.getItem('scepter.newPassword')).toBe('1');
    unmount();

    // Signed in by the code: she has a password already, but asked for a new one.
    const signedIn = fakeSupabase({ signedIn: true, profile: { first_name: 'Ruth', onboarded_at: '2026-12-01T00:00:00Z' } });
    renderAt('/', signedIn.client);
    expect(await screen.findByRole('heading', { name: 'Choose a new password.' })).toBeInTheDocument();
    await user.type(screen.getByLabelText('New password'), 'anewpassword');
    await user.click(screen.getByRole('button', { name: 'Save my new password' }));
    expect(signedIn.raw.auth.updateUser).toHaveBeenCalledWith({ password: 'anewpassword', data: { password_set: true } });
    expect(await screen.findByText('What’s on your heart today?')).toBeInTheDocument();
    expect(sessionStorage.getItem('scepter.newPassword')).toBeNull();
  });

  it('keeps the send button off until the email looks real', async () => {
    renderAt('/', fakeSupabase().client);
    await userEvent.type(await screen.findByLabelText('Your email'), 'ruth@');
    expect(screen.getByRole('button', { name: 'Email me a code' })).toBeDisabled();
  });

  it('Settings → Change your password', async () => {
    const user = userEvent.setup();
    const fake = fakeSupabase({ signedIn: true, profile: { first_name: 'Ruth', onboarded_at: '2026-12-01T00:00:00Z' } });
    renderAt('/settings', fake.client);
    await user.click(await screen.findByRole('link', { name: 'Change your password' }));
    expect(await screen.findByRole('heading', { name: 'Change your password.' })).toBeInTheDocument();
    await user.type(screen.getByLabelText('New password'), 'anewpassword');
    await user.click(screen.getByRole('button', { name: 'Save my new password' }));
    expect(await screen.findByRole('heading', { name: 'Your new password is saved.' })).toBeInTheDocument();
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
