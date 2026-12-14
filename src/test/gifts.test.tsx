import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderAt } from './renderApp';
import { fakeSupabase } from './fakeSupabase';
import { PENDING_CODE_KEY, formatCode } from '../lib/gifts';

const ONBOARDED = { first_name: 'Ruth', onboarded_at: '2026-12-01T00:00:00Z', heart_categories: ['fear'] };
const YEAR = { kind: 'gift', church_name: null, ends_at: '2027-12-06T12:00:00Z' };

let assign: ReturnType<typeof vi.fn>;
beforeEach(() => {
  assign = vi.fn();
  Object.defineProperty(window, 'location', { value: { ...window.location, assign }, configurable: true, writable: true });
});
afterEach(() => {
  localStorage.clear();
});

describe('codes as she types', () => {
  it('formats loosely typed codes', () => {
    expect(formatCode('k7qx2 mp4rw')).toBe('K7QX2-MP4RW');
    expect(formatCode('k7q')).toBe('K7Q');
    expect(formatCode('K7QX2-MP4RW-EXTRA')).toBe('K7QX2-MP4RW');
  });
});

describe('give a gift (no account needed)', () => {
  it('shows the price once, paid once, and goes to Stripe with the name and message', async () => {
    const user = userEvent.setup();
    const fake = fakeSupabase({ signedIn: false });
    renderAt('/gift', fake.client);
    expect(await screen.findByRole('heading', { name: 'Give a year of Scepter.' })).toBeInTheDocument();
    expect(screen.getByText(/One year, \$39\.99, paid once\. It never renews\./)).toBeInTheDocument();
    await user.type(screen.getByLabelText('Her first name (optional)'), 'Naomi');
    await user.type(screen.getByLabelText('A message for her (optional)'), 'You are loved.');
    await user.click(screen.getByRole('button', { name: 'Continue to payment · $39.99' }));
    await waitFor(() => expect(assign).toHaveBeenCalledWith('https://checkout.stripe.com/gift'));
    expect(fake.invoke).toHaveBeenCalledWith('gift', { body: { action: 'checkout', recipientName: 'Naomi', message: 'You are loved.' } });
  });

  it('after cancelling: nothing was charged', async () => {
    renderAt('/gift?checkout=cancelled', fakeSupabase().client);
    expect(await screen.findByText('No problem. Nothing was charged.')).toBeInTheDocument();
  });
});

describe('the gift card after payment', () => {
  it('shows the card with her name, the message and the code, ready to print or share', async () => {
    const fake = fakeSupabase({ giftResult: { code: 'K7QX2-MP4RW', recipientName: 'Naomi', message: 'You are loved.' } });
    renderAt('/gift/thanks?session_id=cs_test_abc12345', fake.client);
    expect(await screen.findByRole('heading', { name: 'Your gift is ready.' })).toBeInTheDocument();
    const card = screen.getByRole('article', { name: 'Gift card' });
    expect(card).toHaveTextContent('For Naomi');
    expect(card).toHaveTextContent('You are loved.');
    expect(card).toHaveTextContent('K7QX2-MP4RW');
    expect(screen.getByRole('button', { name: 'Print the card' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Share with her' })).toBeInTheDocument();
    expect(fake.invoke).toHaveBeenCalledWith('gift', { body: { action: 'card', sessionId: 'cs_test_abc12345' } });
  });

  it('shares a full message, with the link that shows a preview card', async () => {
    const share = vi.fn(async () => {});
    Object.defineProperty(navigator, 'share', { value: share, configurable: true });
    const user = userEvent.setup();
    renderAt('/gift/thanks?session_id=cs_test_abc12345', fakeSupabase({ giftResult: { code: 'K7QX2-MP4RW', recipientName: 'Naomi', message: 'You are loved.' } }).client);
    await user.click(await screen.findByRole('button', { name: 'Share with her' }));
    expect(share).toHaveBeenCalledWith({
      title: 'A gift for you',
      text: 'Naomi, I’m giving you a year of Scepter: a prayer written for you each morning, a private journal, and calm at night.\n\nYou are loved.\n\nYour gift code: K7QX2-MP4RW\n\nTap the link to begin. No card needed.',
      url: expect.stringMatching(/\/g\/\?c=K7QX2-MP4RW$/),
    });
    delete (navigator as unknown as Record<string, unknown>).share;
  });

  it('the printed page holds the code, the steps and Hebrews 4:16 from the WEB', async () => {
    renderAt('/gift/thanks?session_id=cs_test_abc12345', fakeSupabase({ giftResult: { code: 'K7QX2-MP4RW', recipientName: 'Naomi', message: null } }).client);
    await screen.findByRole('heading', { name: 'Your gift is ready.' });
    const sheet = document.querySelector('.gift-print')!;
    expect(sheet).toHaveTextContent('A gift for');
    expect(sheet).toHaveTextContent('Naomi');
    expect(sheet).toHaveTextContent('K7QX2-MP4RW');
    expect(sheet).toHaveTextContent('Let’s therefore draw near with boldness to the throne of grace');
  });

  it('without a payment to look up, says where the code is', async () => {
    renderAt('/gift/thanks', fakeSupabase().client);
    expect(await screen.findByRole('heading', { name: 'We couldn’t find this gift.' })).toBeInTheDocument();
  });
});

describe('redeeming a code', () => {
  it('signed out: keeps the code on this phone and asks her to sign in first', async () => {
    renderAt('/redeem?code=k7qx2mp4rw', fakeSupabase({ signedIn: false }).client);
    expect(await screen.findByRole('heading', { name: 'A year of Scepter is waiting.' })).toBeInTheDocument();
    expect(screen.getByText('K7QX2-MP4RW')).toBeInTheDocument();
    await waitFor(() => expect(localStorage.getItem(PENDING_CODE_KEY)).toBe('K7QX2-MP4RW'));
    expect(screen.getByRole('button', { name: 'Sign in to begin' })).toBeInTheDocument();
  });

  it('after signing in and setting up, the front page takes her back to her code, filled in', async () => {
    localStorage.setItem(PENDING_CODE_KEY, 'K7QX2-MP4RW');
    renderAt('/', fakeSupabase({ signedIn: true, profile: ONBOARDED }).client);
    expect(await screen.findByRole('heading', { name: 'Enter your code.' })).toBeInTheDocument();
    expect(screen.getByLabelText('Your code')).toHaveValue('K7QX2-MP4RW');
    // Only once: going home again shows her day.
    await waitFor(() => expect(localStorage.getItem(PENDING_CODE_KEY)).toBeNull());
  });

  it('a good code starts her year', async () => {
    const user = userEvent.setup();
    let redeemed = false;
    const fake = fakeSupabase({
      signedIn: true,
      profile: ONBOARDED,
      rpcResults: {
        redeem_code: () => {
          redeemed = true;
          return 'ok';
        },
      },
    });
    // After redeeming, her year shows.
    fake.raw.from.mockImplementation(((orig) => (t: string) =>
      t === 'code_memberships' && redeemed
        ? { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: YEAR, error: null }) }) }) }
        : orig(t))(fake.raw.from.getMockImplementation()!));
    renderAt('/redeem?code=K7QX2-MP4RW', fake.client);
    await user.click(await screen.findByRole('button', { name: 'Use my code' }));
    expect(await screen.findByRole('heading', { name: 'Your year of Scepter has begun.' })).toBeInTheDocument();
    expect(screen.getByText(/until December 6, 2027\. You’ll never be charged\./)).toBeInTheDocument();
    expect(fake.raw.rpc).toHaveBeenCalledWith('redeem_code', { p_code: 'K7QX2-MP4RW' });
  });

  it('a paying member is asked to keep the code; nothing changes with her billing', async () => {
    const user = userEvent.setup();
    renderAt('/redeem?code=K7QX2-MP4RW', fakeSupabase({ signedIn: true, profile: ONBOARDED, rpcResults: { redeem_code: 'member' } }).client);
    await user.click(await screen.findByRole('button', { name: 'Use my code' }));
    expect(await screen.findByText(/You already have a membership, so we kept this code for you\. Nothing has changed with your billing\./)).toBeInTheDocument();
    expect(screen.getByText(/pass it on to another mom, or use it after your membership ends/)).toBeInTheDocument();
  });

  it.each([
    ['invalid', 'That code doesn’t look right.'],
    ['used', 'This code has already been used.'],
    ['expired', 'This code’s time has passed.'],
    ['too_many', 'That’s a lot of tries for one day.'],
  ])('%s code: a kind message', async (result, text) => {
    const user = userEvent.setup();
    renderAt('/redeem', fakeSupabase({ signedIn: true, profile: ONBOARDED, rpcResults: { redeem_code: result } }).client);
    await user.type(await screen.findByLabelText('Your code'), 'aaaaa aaaaa');
    await user.click(screen.getByRole('button', { name: 'Use my code' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(text);
  });

  it('the button waits for a whole code', async () => {
    renderAt('/redeem', fakeSupabase({ signedIn: true, profile: ONBOARDED }).client);
    expect(await screen.findByRole('button', { name: 'Use my code' })).toBeDisabled();
  });
});

describe('membership with a gift or church year', () => {
  it('Settings shows her gift year, with no Stripe portal button', async () => {
    renderAt('/settings', fakeSupabase({ signedIn: true, profile: ONBOARDED, codeYear: { ...YEAR, kind: 'church', church_name: 'Grace Chapel' } }).client);
    expect(await screen.findByText('A year of Scepter from Grace Chapel. It ends on December 6, 2027 and never charges you.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Manage or cancel membership' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Become a member' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Give Scepter to a mom' })).toHaveAttribute('href', '/gift');
  });

  it('a gift member writes in the journal and gets prayers like any member', async () => {
    renderAt('/membership', fakeSupabase({ signedIn: true, profile: ONBOARDED, codeYear: YEAR }).client);
    expect(await screen.findByRole('heading', { name: 'You’re a member.' })).toBeInTheDocument();
    expect(screen.getByText('A year of Scepter, given to you. It ends on December 6, 2027 and never charges you.')).toBeInTheDocument();
  });

  it('an ended gift year is not a membership', async () => {
    renderAt('/membership', fakeSupabase({ signedIn: true, profile: ONBOARDED, codeYear: { ...YEAR, ends_at: '2020-01-01T00:00:00Z' } }).client);
    expect(await screen.findByRole('heading', { name: 'Keep praying with Scepter.' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Enter it here' })).toHaveAttribute('href', '/redeem');
  });
});

describe('admin page (codes)', () => {
  const batch = { id: 'b1', church_name: 'Grace Chapel', expires_on: '2099-01-01', created_at: '2026-12-06T00:00:00Z', total: 3, used: 1 };

  it('is not there for anyone but Barbara', async () => {
    renderAt('/admin', fakeSupabase({ signedIn: true, profile: ONBOARDED }).client);
    expect(await screen.findByRole('heading', { name: "This page isn't here." })).toBeInTheDocument();
  });

  it('Barbara sees gift numbers and churches, makes codes, and copies the unused ones', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn(async () => {});
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    const fake = fakeSupabase({
      signedIn: true,
      profile: ONBOARDED,
      rpcResults: {
        is_admin: true,
        gift_counts: [{ sold: 4, redeemed: 2 }],
        church_batches: [batch],
        create_church_codes: 'b1',
        batch_codes: [
          { code: 'AAAAA-22222', redeemed: true },
          { code: 'BBBBB-33333', redeemed: false },
          { code: 'CCCCC-44444', redeemed: false },
        ],
      },
    });
    renderAt('/admin/codes', fake.client);
    expect(await screen.findByText('4 given · 2 used')).toBeInTheDocument();
    expect(screen.getByText('Grace Chapel')).toBeInTheDocument();
    expect(screen.getByText(/1 of 3 used · until Jan 1, 2099/)).toBeInTheDocument();

    await user.type(screen.getByLabelText('Church name'), 'Hope Church');
    await user.clear(screen.getByLabelText('Number of codes'));
    await user.type(screen.getByLabelText('Number of codes'), '3');
    await user.click(screen.getByRole('button', { name: 'Make codes' }));
    await waitFor(() => expect(fake.raw.rpc).toHaveBeenCalledWith('create_church_codes', expect.objectContaining({ p_church: 'Hope Church', p_count: 3 })));
    expect(await screen.findByText('BBBBB-33333')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Copy unused codes' }));
    expect(writeText).toHaveBeenCalledTimes(1);
    const copied = (writeText.mock.calls[0] as unknown as [string])[0];
    expect(copied).toContain('BBBBB-33333');
    expect(copied).toContain('CCCCC-44444');
    expect(copied).not.toContain('AAAAA-22222');
    expect(await screen.findByText('Copied 2 unused codes, each with its link.')).toBeInTheDocument();
  });

  it('Settings links to the admin page only for Barbara', async () => {
    renderAt('/settings', fakeSupabase({ signedIn: true, profile: ONBOARDED, rpcResults: { is_admin: true } }).client);
    expect(await screen.findByRole('link', { name: 'Admin' })).toHaveAttribute('href', '/admin');
  });
});

describe('sign-in page', () => {
  it('mentions codes and gifts in the fine print', async () => {
    renderAt('/', fakeSupabase({ signedIn: false }).client);
    expect(await screen.findByRole('link', { name: 'enter it here' })).toHaveAttribute('href', '/redeem');
    expect(screen.getByRole('link', { name: 'give Scepter to a mom' })).toHaveAttribute('href', '/gift');
  });
});
