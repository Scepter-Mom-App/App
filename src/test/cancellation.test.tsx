// Cancellation flow in the app (Barbara, 2026-12-09): the sign-in email box, the one question from her cancellation
// email (/feedback), and Barbara's admin page of answers.
import { afterEach, describe, expect, it } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderAt } from './renderApp';
import { fakeSupabase } from './fakeSupabase';
import { EMAIL_UPDATES_KEY } from '../lib/emailUpdates';

const ONBOARDED = { first_name: 'Ruth', onboarded_at: '2026-12-01T00:00:00Z', heart_categories: ['fear'], age_confirmed_at: '2026-12-01T00:00:00Z' };
const TOKEN = 'a'.repeat(48);

afterEach(() => {
  localStorage.clear();
});

describe('“Send me prayers and updates by email” at sign-in', () => {
  it('starts ticked; if she unticks it, nothing is sent and this phone remembers her no', async () => {
    const user = userEvent.setup();
    const fake = fakeSupabase({ signedIn: false });
    const first = renderAt('/', fake.client);
    const box = await screen.findByRole('checkbox', { name: 'Send me prayers and updates by email' });
    expect(box).toBeChecked();
    await user.click(box);
    await user.type(screen.getByLabelText('Your email'), 'ruth@example.com');
    await user.click(screen.getByRole('checkbox', { name: 'I’m 18 or older' }));
    await user.click(screen.getByRole('button', { name: 'Email me a sign-in link' }));
    await waitFor(() => expect(fake.raw.auth.signInWithOtp).toHaveBeenCalled());
    expect(localStorage.getItem(EMAIL_UPDATES_KEY)).toBe('no');
    first.unmount();
    renderAt('/', fakeSupabase({ signedIn: false }).client);
    expect(await screen.findByRole('checkbox', { name: 'Send me prayers and updates by email' })).not.toBeChecked();
    const signedIn = fakeSupabase({ signedIn: true, profile: ONBOARDED });
    renderAt('/', signedIn.client);
    await screen.findAllByText('What’s on your heart today?');
    expect(signedIn.invoke).not.toHaveBeenCalledWith('email', expect.anything());
  });

  it('left ticked: remembered on this phone, then recorded once she has signed in', async () => {
    const user = userEvent.setup();
    const out = fakeSupabase({ signedIn: false });
    const first = renderAt('/', out.client);
    await user.type(await screen.findByLabelText('Your email'), 'ruth@example.com');
    await user.click(screen.getByRole('checkbox', { name: 'I’m 18 or older' }));
    expect(screen.getByRole('checkbox', { name: 'Send me prayers and updates by email' })).toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Email me a sign-in link' }));
    await waitFor(() => expect(localStorage.getItem(EMAIL_UPDATES_KEY)).toMatch(/^\d{4}-/));
    first.unmount();

    const signedIn = fakeSupabase({ signedIn: true, profile: ONBOARDED, invokeResult: { listed: true } });
    renderAt('/', signedIn.client);
    await waitFor(() => expect(signedIn.invoke).toHaveBeenCalledWith('email', { body: { action: 'updates', agree: true } }));
    await waitFor(() => expect(localStorage.getItem(EMAIL_UPDATES_KEY)).toBe('sent'));
  });

  it('if recording fails, it is tried again on the next open', async () => {
    localStorage.setItem(EMAIL_UPDATES_KEY, '2026-12-09T00:00:00Z');
    const fake = fakeSupabase({ signedIn: true, profile: ONBOARDED, invokeResult: new Error('offline') });
    renderAt('/', fake.client);
    await waitFor(() => expect(fake.invoke).toHaveBeenCalledWith('email', { body: { action: 'updates', agree: true } }));
    expect(localStorage.getItem(EMAIL_UPDATES_KEY)).toBe('2026-12-09T00:00:00Z');
  });

  it('no box ticked: nothing is sent', async () => {
    const fake = fakeSupabase({ signedIn: true, profile: ONBOARDED });
    renderAt('/', fake.client);
    expect(await screen.findByText('What’s on your heart today?')).toBeInTheDocument();
    expect(fake.invoke).not.toHaveBeenCalledWith('email', expect.anything());
  });
});

describe('“What could we have done better?” (/feedback)', () => {
  it('works without signing in; anonymous unless she ticks “It’s okay to write back to me”', async () => {
    const user = userEvent.setup();
    const fake = fakeSupabase({ signedIn: false, invokeResult: { ok: true, level: 0 } });
    renderAt(`/feedback?c=${TOKEN}`, fake.client);
    expect(await screen.findByRole('heading', { name: 'What could we have done better?' })).toBeInTheDocument();
    const box = screen.getByRole('checkbox', { name: 'It’s okay to write back to me' });
    expect(box).not.toBeChecked();
    expect(screen.getByText('Your answer reaches us without your name or email address.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled();
    await user.type(screen.getByLabelText('Your answer'), 'More prayers for teenagers.');
    await user.click(box);
    expect(screen.getByText('We’ll see your email address next to your answer.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByRole('heading', { name: 'Thank you.' })).toBeInTheDocument();
    expect(fake.invoke).toHaveBeenCalledWith('email', {
      body: { action: 'feedback', token: TOKEN, answer: 'More prayers for teenagers.', contactOk: true },
    });
    expect(screen.getAllByTestId('crisis-line')[0]).toBeInTheDocument();
  });

  it('a heavy answer (Level 1) adds the one quiet line', async () => {
    const user = userEvent.setup();
    renderAt(`/feedback?c=${TOKEN}`, fakeSupabase({ signedIn: false, invokeResult: { ok: true, level: 1 } }).client);
    await user.type(await screen.findByLabelText('Your answer'), 'Everything feels heavy lately.');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByRole('link', { name: 'Help is one tap away.' })).toHaveAttribute('href', '/support');
  });

  it('a Level 2 answer pauses for the support screen; “I’m safe” comes back to the thank-you', async () => {
    const user = userEvent.setup();
    renderAt(`/feedback?c=${TOKEN}`, fakeSupabase({ signedIn: false, invokeResult: { ok: true, level: 2 } }).client);
    await user.type(await screen.findByLabelText('Your answer'), 'Something else');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    await user.click(await screen.findByRole('button', { name: /I’m safe, take me back/ }));
    expect(await screen.findByRole('heading', { name: 'Thank you.' })).toBeInTheDocument();
  });

  it('an old or wrong link says so kindly; a failed send can be tried again', async () => {
    const user = userEvent.setup();
    const expired = Object.assign(new Error('not found'), { context: { status: 404 } });
    const first = renderAt(`/feedback?c=${TOKEN}`, fakeSupabase({ signedIn: false, invokeResult: expired }).client);
    await user.type(await screen.findByLabelText('Your answer'), 'Hello');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByRole('heading', { name: 'This link has expired.' })).toBeInTheDocument();
    first.unmount();

    renderAt('/feedback', fakeSupabase({ signedIn: false }).client);
    expect(await screen.findByRole('heading', { name: 'This link has expired.' })).toBeInTheDocument();
  });

  it('a send that does not go through shows a calm retry message', async () => {
    const user = userEvent.setup();
    renderAt(`/feedback?c=${TOKEN}`, fakeSupabase({ signedIn: false, invokeResult: new Error('offline') }).client);
    await user.type(await screen.findByLabelText('Your answer'), 'Hello');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('We couldn’t send your answer. Please try again in a moment.');
    expect(screen.getByLabelText('Your answer')).toHaveValue('Hello');
  });
});

describe('admin: answers to the question', () => {
  it('shows each answer with its plan and date; the email only when she said it is okay to write back', async () => {
    const fake = fakeSupabase({
      signedIn: true,
      profile: ONBOARDED,
      rpcResults: {
        is_admin: true,
        admin_cancel_feedback: [
          { answered_on: '2026-12-09', plan: 'founding', answer: 'I wanted more night prayers.', email: 'b@example.com' },
          { answered_on: '2026-12-08', plan: 'monthly', answer: '[name] and I loved it, money is tight.', email: null },
        ],
      },
    });
    renderAt('/admin/feedback', fake.client);
    expect(await screen.findByText('I wanted more night prayers.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'b@example.com' })).toHaveAttribute('href', 'mailto:b@example.com');
    expect(screen.getByText('[name] and I loved it, money is tight.')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /@/ })).toHaveLength(1);
    expect(screen.getByText(/Founding/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Feedback' })).toHaveAttribute('href', '/admin/feedback');
  });
});
