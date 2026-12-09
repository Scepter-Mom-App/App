import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderAt } from './renderApp';
import { fakeSupabase, type PrayerRowFake } from './fakeSupabase';
import { PLANS } from '../../supabase/functions/_shared/plans.ts';
import { PENDING_PLAN_KEY, readPendingPlan, savePendingPlan } from '../lib/membership';

const ONBOARDED = { first_name: 'Ruth', onboarded_at: '2026-12-01T00:00:00Z', heart_categories: ['fear'] };
const oldPrayer = (i: number): PrayerRowFake => ({
  id: `old${i}`,
  prayer_date: `2026-11-2${i}`,
  categories: ['fear'],
  verse_category: 'fear',
  verse_ref: 'Psalm 56:3-4',
  prayer: 'Lord, … Amen.',
  step: 'Breathe.',
  source: 'ai',
  celebration: false,
  saved: false,
  rating: null,
  rating_note: null,
});

let assign: ReturnType<typeof vi.fn>;
beforeEach(() => {
  assign = vi.fn();
  Object.defineProperty(window, 'location', { value: { ...window.location, assign }, configurable: true, writable: true });
});
afterEach(() => {
  PLANS.founding.available = true;
  localStorage.removeItem(PENDING_PLAN_KEY);
});

describe('free prayers and the paywall', () => {
  it('shows how many free prayers are left', async () => {
    renderAt('/', fakeSupabase({ signedIn: true, profile: ONBOARDED, prayers: [oldPrayer(1)] }).client);
    expect(await screen.findByText('A few free prayers are still yours before membership.')).toBeInTheDocument();
  });

  it('invites her to membership once her free prayers are used', async () => {
    renderAt('/', fakeSupabase({ signedIn: true, profile: ONBOARDED, prayers: [oldPrayer(1), oldPrayer(2), oldPrayer(3)] }).client);
    expect(await screen.findByText('You’ve received your free prayers.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'See membership' })).toHaveAttribute('href', '/membership');
  });

  it('goes to membership when the service says the free prayers are used', async () => {
    const user = userEvent.setup();
    renderAt('/', fakeSupabase({ signedIn: true, profile: ONBOARDED, invokeResult: { status: 'paywall' } }).client);
    await user.click(await screen.findByRole('button', { name: 'Pray with me' }));
    expect(await screen.findByRole('heading', { name: 'Keep praying with Scepter.' })).toBeInTheDocument();
  });

  it('shows no free-prayer count to members', async () => {
    renderAt('/', fakeSupabase({ signedIn: true, profile: ONBOARDED, subscription: { status: 'active', plan: 'yearly' } }).client);
    await screen.findByRole('button', { name: 'Pray with me' });
    expect(screen.queryByText(/free prayers? left/)).toBeNull();
  });
});

describe('membership page (honest paywall)', () => {
  it('shows yearly first as the best value (the founding price while it’s open), then monthly', async () => {
    const fake = fakeSupabase({ signedIn: true, profile: ONBOARDED });
    renderAt('/membership', fake.client);
    const yearly = await screen.findByRole('button', { name: /^Yearly · \$29\.99\/year · Best value/ });
    expect(yearly).toHaveTextContent('About $2.50 a month. Founding price, locked in for as long as you stay a member.');
    expect(yearly).toHaveAttribute('aria-pressed', 'true');
    const monthly = screen.getByRole('button', { name: /^Monthly · \$9\.99\/month/ });
    expect(yearly.compareDocumentPosition(monthly) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByText(/\$39\.99/)).toBeNull(); // the founding price stands in for it
    expect(
      screen.getByText(/Your founding price stays \$29\.99\/year as long as your membership stays active\. If you cancel, rejoining is at\s+the current price\./),
    ).toBeInTheDocument();
    expect(fake.raw.rpc).toHaveBeenCalledWith('count_paywall_view');
  });

  it('once the 500 founding places are taken: $39.99/year, about $3.33 a month, and no founding note', async () => {
    const user = userEvent.setup();
    const fake = fakeSupabase({ signedIn: true, profile: ONBOARDED, foundingSpotsLeft: 0 });
    renderAt('/membership', fake.client);
    const yearly = await screen.findByRole('button', { name: /^Yearly · \$39\.99\/year · Best value\s*About \$3\.33 a month\.$/ });
    await waitFor(() => expect(screen.queryByText(/Founding price/)).toBeNull());
    expect(yearly).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByText(/founding price stays/)).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Start your 7-day free trial' }));
    expect(fake.invoke).toHaveBeenCalledWith('billing', { body: { action: 'checkout', plan: 'yearly' } });
  });

  it('from a founding link once the spots are gone: a kind line, then the regular price', async () => {
    renderAt('/membership?plan=founding', fakeSupabase({ signedIn: true, profile: ONBOARDED, foundingSpotsLeft: 0 }).client);
    expect(
      await screen.findByText('All founding spots have been claimed. Thank you for being here. Here’s our regular membership.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Yearly · \$39\.99\/year/ })).toHaveAttribute('aria-pressed', 'true');
  });

  it('no such line while founding spots are open, or when she didn’t come from a founding link', async () => {
    const { unmount } = renderAt('/membership?plan=founding', fakeSupabase({ signedIn: true, profile: ONBOARDED, foundingSpotsLeft: 12 }).client);
    await screen.findByRole('button', { name: /^Yearly · \$29\.99\/year/ });
    expect(screen.queryByText(/All founding spots have been claimed/)).toBeNull();
    unmount();
    renderAt('/membership', fakeSupabase({ signedIn: true, profile: ONBOARDED, foundingSpotsLeft: 0 }).client);
    await screen.findByRole('button', { name: /^Yearly · \$39\.99\/year/ });
    expect(screen.queryByText(/All founding spots have been claimed/)).toBeNull();
  });

  it('monthly can be chosen', async () => {
    const user = userEvent.setup();
    const fake = fakeSupabase({ signedIn: true, profile: ONBOARDED });
    renderAt('/membership', fake.client);
    await user.click(await screen.findByRole('button', { name: /^Monthly · \$9\.99\/month/ }));
    await user.click(screen.getByRole('button', { name: 'Start your 7-day free trial' }));
    expect(fake.invoke).toHaveBeenCalledWith('billing', { body: { action: 'checkout', plan: 'monthly' } });
  });

  it('hides the founding offer when it is switched off', async () => {
    PLANS.founding.available = false;
    renderAt('/membership', fakeSupabase({ signedIn: true, profile: ONBOARDED }).client);
    await screen.findByRole('button', { name: /Yearly/ });
    expect(screen.queryByRole('button', { name: /Founding/ })).toBeNull();
  });

  it('is honest: trial, easy cancel, journal kept, no countdowns', async () => {
    renderAt('/membership', fakeSupabase({ signedIn: true, profile: ONBOARDED }).client);
    expect(await screen.findByText('You won’t be charged during the 7-day free trial.')).toBeInTheDocument();
    expect(screen.getByText(/cancel anytime from Settings/)).toBeInTheDocument();
    expect(screen.getByText(/you can still read and delete your journal entries/)).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/hurry|only \d+ left|expires in|limited time|last chance/i);
  });

  it('starts Stripe checkout for the chosen plan', async () => {
    const user = userEvent.setup();
    const fake = fakeSupabase({ signedIn: true, profile: ONBOARDED });
    renderAt('/membership', fake.client);
    await user.click(await screen.findByRole('button', { name: /Monthly/ }));
    await user.click(screen.getByRole('button', { name: 'Start your 7-day free trial' }));
    expect(fake.invoke).toHaveBeenCalledWith('billing', { body: { action: 'checkout', plan: 'monthly' } });
    expect(assign).toHaveBeenCalledWith('https://checkout.stripe.com/test');
  });

  it('does not promise a second free trial', async () => {
    renderAt('/membership', fakeSupabase({ signedIn: true, profile: ONBOARDED, subscription: { status: 'canceled', had_trial: true } }).client);
    expect(await screen.findByRole('button', { name: 'Continue to payment' })).toBeInTheDocument();
    expect(screen.queryByText(/free trial/)).toBeNull();
  });

  it('says plainly that nothing was charged if she backs out of checkout', async () => {
    renderAt('/membership?checkout=cancelled', fakeSupabase({ signedIn: true, profile: ONBOARDED }).client);
    expect(await screen.findByText('No problem. Nothing was charged.')).toBeInTheDocument();
  });

  it('welcomes her after a successful checkout', async () => {
    renderAt(
      '/membership?checkout=success',
      fakeSupabase({ signedIn: true, profile: ONBOARDED, subscription: { status: 'trialing', plan: 'yearly', trial_end: '2026-12-09T00:00:00Z', had_trial: true } }).client,
    );
    expect(await screen.findByRole('heading', { name: 'Welcome. You’re a member.' })).toBeInTheDocument();
    expect(screen.getByText(/Free trial of the Yearly plan\. Your first payment is on December/)).toBeInTheDocument();
  });

  it('explains when payments are not set up yet', async () => {
    const user = userEvent.setup();
    const err = Object.assign(new Error('x'), { context: new Response('{}', { status: 503 }) });
    renderAt('/membership', fakeSupabase({ signedIn: true, profile: ONBOARDED, billingResult: err }).client);
    await user.click(await screen.findByRole('button', { name: 'Start your 7-day free trial' }));
    expect(await screen.findByText('Payments aren’t set up yet.')).toBeInTheDocument();
  });
});

describe('Settings: manage or cancel', () => {
  it('shows her membership and a clearly visible way to cancel', async () => {
    const user = userEvent.setup();
    const fake = fakeSupabase({
      signedIn: true,
      profile: ONBOARDED,
      subscription: { status: 'active', plan: 'monthly', current_period_end: '2027-01-01T00:00:00Z' },
    });
    renderAt('/settings', fake.client);
    expect(await screen.findByText(/Monthly\. Renews on January 1, 2027\./)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Manage or cancel membership' }));
    expect(fake.invoke).toHaveBeenCalledWith('billing', { body: { action: 'portal' } });
    expect(assign).toHaveBeenCalled();
  });

  it('shows when a canceled membership ends', async () => {
    renderAt(
      '/settings',
      fakeSupabase({
        signedIn: true,
        profile: ONBOARDED,
        subscription: { status: 'active', plan: 'yearly', cancel_at_period_end: true, current_period_end: '2027-12-01T12:00:00Z' },
      }).client,
    );
    expect(await screen.findByText(/Canceled: your membership ends on December 1, 2027/)).toBeInTheDocument();
  });

  it('offers membership to someone who is not a member', async () => {
    renderAt('/settings', fakeSupabase({ signedIn: true, profile: ONBOARDED }).client);
    expect(await screen.findByText(/Not a member yet\. A few free prayers are still yours\./)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Become a member' })).toHaveAttribute('href', '/membership');
    expect(screen.queryByRole('button', { name: 'Manage or cancel membership' })).toBeNull();
  });
});

describe('joining from an email link (/join): one link, straight to checkout', () => {
  it('signed out: remembers the founding plan on this phone and shows sign-in', async () => {
    renderAt('/join', fakeSupabase({ signedIn: false }).client);
    expect(await screen.findByRole('heading', { name: 'Come boldly.' })).toBeInTheDocument();
    expect(readPendingPlan()).toBe('founding');
  });

  it('after sign-in and setup, the front page opens membership with Founding chosen, once', async () => {
    const user = userEvent.setup();
    savePendingPlan('founding');
    const fake = fakeSupabase({ signedIn: true, profile: ONBOARDED });
    renderAt('/', fake.client);
    expect(await screen.findByRole('heading', { name: 'Keep praying with Scepter.' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Yearly · \$29\.99\/year/ })).toHaveAttribute('aria-pressed', 'true');
    await waitFor(() => expect(localStorage.getItem(PENDING_PLAN_KEY)).toBeNull());
    await user.click(screen.getByRole('button', { name: 'Start your 7-day free trial' }));
    expect(fake.invoke).toHaveBeenCalledWith('billing', { body: { action: 'checkout', plan: 'founding' } });
  });

  it('a member who taps the link just sees that she is a member', async () => {
    savePendingPlan('founding');
    renderAt('/', fakeSupabase({ signedIn: true, profile: ONBOARDED, subscription: { status: 'active', plan: 'yearly' } }).client);
    expect(await screen.findByRole('heading', { name: 'You’re a member.' })).toBeInTheDocument();
  });

  it('?plan= chooses another plan; once the founding places are gone it falls back to Yearly', async () => {
    renderAt('/membership?plan=monthly', fakeSupabase({ signedIn: true, profile: ONBOARDED }).client);
    expect(await screen.findByRole('button', { name: /Monthly/ })).toHaveAttribute('aria-pressed', 'true');
  });

  it('founding chosen but closed: Yearly is chosen instead', async () => {
    renderAt('/membership?plan=founding', fakeSupabase({ signedIn: true, profile: ONBOARDED, foundingSpotsLeft: 0 }).client);
    await waitFor(() => expect(screen.getByRole('button', { name: /Yearly/ })).toHaveAttribute('aria-pressed', 'true'));
  });

  it('an old link (over 14 days) is forgotten, and a made-up plan is ignored', () => {
    savePendingPlan('founding', Date.now() - 15 * 86_400_000);
    expect(readPendingPlan()).toBeNull();
    localStorage.setItem(PENDING_PLAN_KEY, JSON.stringify({ plan: 'free-forever', at: Date.now() }));
    expect(readPendingPlan()).toBeNull();
  });
});
