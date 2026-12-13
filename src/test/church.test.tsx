// Church sponsorship (Barbara, 2026-12-13): the church's private pages (cards, counts), Barbara's admin counters and
// "sponsored" checkbox, and no founding price for a mom whose year a church sponsored.
import { describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderAt } from './renderApp';
import { fakeSupabase } from './fakeSupabase';
import { tokenFromHash } from '../lib/church';

const T = 'a'.repeat(64);
const ONBOARDED = { first_name: 'Ruth', onboarded_at: '2026-12-01T00:00:00Z', heart_categories: ['fear'] };

describe('the private link', () => {
  it('reads only a 64-character token after #t=', () => {
    expect(tokenFromHash(`#t=${T}`)).toBe(T);
    expect(tokenFromHash('#t=abc')).toBeNull();
    expect(tokenFromHash('')).toBeNull();
  });
});

describe('printable gift cards (no sign-in)', () => {
  it('one card per unused code, with the church, the code, the existing redeem screen and the date', async () => {
    const fake = fakeSupabase({
      signedIn: false,
      rpcResults: { church_cards: [{ church_name: 'Grace Chapel', expires_on: '2027-12-13', codes: ['AAAAA-22222', 'BBBBB-33333'] }] },
    });
    renderAt(`/church/cards#t=${T}`, fake.client);
    expect(await screen.findByRole('heading', { name: 'Your gift cards' })).toBeInTheDocument();
    expect(fake.raw.rpc).toHaveBeenCalledWith('church_cards', { p_token: T });
    const cards = within(screen.getByRole('list', { name: 'Gift cards' })).getAllByRole('listitem', { name: '' }).filter((li) => li.classList.contains('church-card'));
    expect(cards).toHaveLength(2);
    expect(cards[0]).toHaveTextContent('A gift from Grace Chapel');
    expect(cards[0]).toHaveTextContent('AAAAA-22222');
    expect(within(cards[0]).getByText(/\/redeem$/).tagName).toBe('STRONG'); // the existing redeem screen
    expect(cards[0]).toHaveTextContent('Use by December 13, 2027.');
    expect(screen.getByRole('button', { name: 'Print the cards' })).toBeInTheDocument();
  });

  it('a wrong link says so kindly', async () => {
    renderAt(`/church/cards#t=${T}`, fakeSupabase({ signedIn: false, rpcResults: { church_cards: [] } }).client);
    expect(await screen.findByRole('heading', { name: 'We couldn’t find these cards.' })).toBeInTheDocument();
  });
});

describe('the church’s report (no sign-in)', () => {
  it('counts only: used and remaining, never who', async () => {
    const fake = fakeSupabase({ signedIn: false, rpcResults: { church_report: [{ church_name: 'Grace Chapel', expires_on: '2099-12-13', total: 5, redeemed: 2 }] } });
    renderAt(`/church/report#t=${T}`, fake.client);
    expect(await screen.findByRole('heading', { name: 'Your memberships' })).toBeInTheDocument();
    expect(fake.raw.rpc).toHaveBeenCalledWith('church_report', { p_token: T });
    expect(screen.getByText('Used').nextSibling).toHaveTextContent('2');
    expect(screen.getByText('Remaining').nextSibling).toHaveTextContent('3');
    expect(screen.getByText(/2 of 5 codes have been used\. Unused codes can be used until December 13, 2099\./)).toBeInTheDocument();
    expect(screen.getByText(/It never shows who used them/)).toBeInTheDocument();
  });

  it('without a token, asks for the link from the email', async () => {
    renderAt('/church/report', fakeSupabase({ signedIn: false }).client);
    expect(await screen.findByRole('heading', { name: 'We couldn’t find this page.' })).toBeInTheDocument();
  });
});

describe('admin: church batches and sponsored memberships', () => {
  const bought = {
    id: 'b1', church_name: 'Grace Chapel', expires_on: '2099-01-01', created_at: '2026-12-13T00:00:00Z', total: 5, used: 2,
    paid_cents: 19995, contact_name: 'Ruth Moore', contact_email: 'ruth@example.com', sponsored: false,
  };
  const hand = { ...bought, id: 'b2', church_name: 'Sponsored, December', total: 1, used: 0, paid_cents: null, contact_name: null, contact_email: null, sponsored: true };

  it('shows each batch with date, quantity, amount and redemptions, the counters, and makes sponsored codes', async () => {
    const user = userEvent.setup();
    const fake = fakeSupabase({
      signedIn: true,
      profile: ONBOARDED,
      rpcResults: {
        is_admin: true,
        gift_counts: [{ sold: 0, redeemed: 0 }],
        church_batches: [bought, hand],
        admin_sponsorship: [{ paid: 23, earned: 2, given: 1 }],
        create_church_codes: 'b3',
        batch_codes: [],
      },
    });
    renderAt('/admin/codes', fake.client);
    expect(await screen.findByText('Bought Dec 13, 2026 · 5 memberships · $199.95 paid')).toBeInTheDocument();
    expect(screen.getByText('2 of 5 used · until Jan 1, 2099')).toBeInTheDocument();
    expect(screen.getByText('Contact: Ruth Moore, ruth@example.com')).toBeInTheDocument();
    expect(screen.getByText('Made Dec 13, 2026 · Sponsored')).toBeInTheDocument();
    expect(screen.getByText('Paid memberships').nextSibling).toHaveTextContent('23');
    expect(screen.getByText('Sponsored, earned').nextSibling).toHaveTextContent('2');
    expect(screen.getByText('Sponsored, given').nextSibling).toHaveTextContent('1');

    await user.type(screen.getByLabelText(/^Church name/), 'Sponsored, January');
    await user.clear(screen.getByLabelText('Number of codes'));
    await user.type(screen.getByLabelText('Number of codes'), '1');
    await user.click(screen.getByLabelText('Sponsored: for a mom who asked for a sponsored membership'));
    await user.click(screen.getByRole('button', { name: 'Make codes' }));
    await waitFor(() =>
      expect(fake.raw.rpc).toHaveBeenCalledWith('create_church_codes', expect.objectContaining({ p_church: 'Sponsored, January', p_count: 1, p_sponsored: true })),
    );
  });
});

describe('after a church-sponsored year', () => {
  it('the regular yearly price, never founding, and no "founding spots" line', async () => {
    const fake = fakeSupabase({
      signedIn: true,
      profile: ONBOARDED,
      foundingSpotsLeft: 300,
      codeYear: { kind: 'church', church_name: 'Grace Chapel', ends_at: '2026-12-01T00:00:00Z' },
    });
    renderAt('/membership?plan=founding', fake.client);
    expect(await screen.findByRole('button', { name: /^Yearly · \$39\.99\/year/ })).toHaveAttribute('aria-pressed', 'true');
    await waitFor(() => expect(screen.queryByText(/Founding price/)).toBeNull());
    expect(screen.queryByText(/All founding spots have been claimed/)).toBeNull();
  });
});
