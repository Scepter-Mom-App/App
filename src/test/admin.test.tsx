import { describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderAt } from './renderApp';
import { fakeSupabase } from './fakeSupabase';
import notesFile from '../data/verse-notes.json';
import library from '../data/verse-library.json';

const ONBOARDED = { first_name: 'Barbara', onboarded_at: '2026-12-01T00:00:00Z', heart_categories: ['rest'] };
const METRICS = {
  signups_total: 41, signups_7d: 6, signups_30d: 30, onboarded: 38, trials_started: 12, trialing_now: 3,
  paying_monthly: 2, paying_yearly: 4, paying_founding: 5, cancelling: 1, cancelled: 2,
  gifts_sold: 3, gifts_redeemed: 2, church_codes: 50, church_redeemed: 9, code_years_active: 11,
};
const admin = (extra: Record<string, unknown> = {}, opts: Record<string, unknown> = {}) =>
  fakeSupabase({ signedIn: true, profile: ONBOARDED, rpcResults: { is_admin: true, admin_metrics: METRICS, ...extra }, ...opts });

describe('admin area', () => {
  it('is “page not found” for everyone but Barbara', async () => {
    for (const path of ['/admin', '/admin/prayers', '/admin/verses', '/admin/codes', '/admin/feedback']) {
      const { unmount } = renderAt(path, fakeSupabase({ signedIn: true, profile: ONBOARDED }).client);
      expect(await screen.findByRole('heading', { name: "This page isn't here." })).toBeInTheDocument();
      unmount();
    }
  });

  it('Overview shows counts only', async () => {
    renderAt('/admin', admin().client);
    expect(await screen.findByRole('heading', { level: 1, name: 'Overview' })).toBeInTheDocument();
    const members = await screen.findByRole('region', { name: 'Members' });
    expect(within(members).getByText('Paying now').nextSibling).toHaveTextContent('11');
    expect(screen.getByRole('navigation', { name: 'Admin' })).toBeInTheDocument();
  });

  it('Overview shows who saw the prices and who finished checkout, yearly (founding included) vs monthly', async () => {
    const now = new Date();
    const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
    const paywall = [
      { month, event: 'view', plan: 'none', count: 40 },
      { month, event: 'checkout', plan: 'founding', count: 9 },
      { month, event: 'checkout', plan: 'monthly', count: 4 },
      { month, event: 'paid', plan: 'founding', count: 6 },
      { month: '2000-01-01', event: 'view', plan: 'none', count: 5 },
    ];
    renderAt('/admin', admin({ admin_paywall: paywall }).client);
    const now6 = await screen.findByRole('region', { name: 'Membership screen, last 6 months' });
    const thisMonth = screen.getByRole('region', { name: 'Membership screen, this month' });
    await waitFor(() => expect(within(thisMonth).getByText('Saw the prices').nextSibling).toHaveTextContent('40'));
    expect(within(now6).getByText('Saw the prices').nextSibling).toHaveTextContent('45');
    expect(within(thisMonth).getByText('Opened checkout, yearly').nextSibling).toHaveTextContent('9');
    expect(within(thisMonth).getByText('Opened checkout, monthly').nextSibling).toHaveTextContent('4');
    expect(within(thisMonth).getByText('Finished checkout, yearly').nextSibling).toHaveTextContent('6');
    expect(within(thisMonth).getByText('Finished checkout, monthly').nextSibling).toHaveTextContent('0');
  });

  it('Prayers shows “Not quite” with her note and a weekly sample, names hidden by the database', async () => {
    const fake = admin({
      admin_not_quite: [
        { prayer_date: '2026-12-05', source: 'ai', verse_category: 'rest', verse_ref: 'Psalm 4:8', prayer: 'Lord, help [name] sleep. Amen.', step: 'Rest.', rating_note: 'Too short for [name].' },
      ],
      admin_ai_sample: [
        { prayer_date: '2026-12-06', verse_category: 'fear', verse_ref: 'Isaiah 41:10', prayer: 'Lord, You hold me. Amen.', step: 'Breathe.', rating: 1, rating_note: null },
      ],
    });
    renderAt('/admin/prayers', fake.client);
    expect(await screen.findByText('Lord, help [name] sleep. Amen.')).toBeInTheDocument();
    expect(screen.getByText('Her note: “Too short for [name].”')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'This week’s sample' }));
    expect(await screen.findByText('Lord, You hold me. Amen.')).toBeInTheDocument();
    expect(fake.client.rpc).toHaveBeenCalledWith('admin_ai_sample', { p_days: 7, p_limit: 30 });
  });

  it('Verses: shows the WEB text with its line; removes a verse; approves one or the whole topic with their lines', async () => {
    const first = Object.keys(library.categories)[0];
    const refs = (library.categories as Record<string, { refs: string[] }>)[first].refs;
    const ref = refs[0];
    const fake = admin({ admin_set_verse: null, admin_approve_verses: null }, { verseApprovals: [] });
    renderAt('/admin/verses', fake.client);
    expect(await screen.findByText(notesFile.notes[ref as keyof typeof notesFile.notes])).toBeInTheDocument();
    expect(screen.getAllByText(/Not reviewed/).length).toBe(refs.length);
    fireEvent.click(screen.getByRole('button', { name: `Remove ${ref}` }));
    await waitFor(() => expect(fake.client.rpc).toHaveBeenCalledWith('admin_set_verse', { p_category: first, p_ref: ref, p_removed: true }));
    fireEvent.click(screen.getByRole('button', { name: `Approve ${refs[1]}` }));
    await waitFor(() =>
      expect(fake.client.rpc).toHaveBeenCalledWith('admin_approve_verses', { p_items: [{ ref: refs[1], note: notesFile.notes[refs[1] as keyof typeof notesFile.notes] }] }),
    );
    fireEvent.click(screen.getByRole('button', { name: `Approve all ${refs.length} in “${library.categories[first as keyof typeof library.categories].label}”` }));
    await waitFor(() => expect(fake.client.rpc).toHaveBeenCalledWith('admin_approve_verses', { p_items: refs.map((r) => ({ ref: r, note: notesFile.notes[r as keyof typeof notesFile.notes] })) }));
  });

  it('Verses: every topic is in view and one tap opens it', async () => {
    const cats = Object.entries(library.categories as Record<string, { label: string; refs: string[] }>);
    renderAt('/admin/verses', admin({}, { verseApprovals: [] }).client);
    const topics = await screen.findByRole('group', { name: 'Topics' });
    const buttons = within(topics).getAllByRole('button');
    expect(buttons).toHaveLength(cats.length);
    expect(buttons[0]).toHaveAttribute('aria-pressed', 'true');
    const [, second] = cats[1];
    fireEvent.click(within(topics).getByRole('button', { name: new RegExp(`^${second.label}`) }));
    expect(screen.getByRole('heading', { name: second.label })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: `Approve all ${second.refs.length} in “${second.label}”` })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: `Approve ${second.refs[0]}` })).toBeInTheDocument();
    expect(within(topics).getByRole('button', { name: new RegExp(`^${second.label}`) })).toHaveAttribute('aria-pressed', 'true');
  });

  it('Verses: a line changed since she approved it asks for her OK again', async () => {
    const first = Object.keys(library.categories)[0];
    const ref = (library.categories as Record<string, { refs: string[] }>)[first].refs[0];
    renderAt('/admin/verses', admin({}, { verseApprovals: [{ ref, note: 'An older line.' }] }).client);
    expect(await screen.findByText(/Line changed, please approve again/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: `Approve ${ref}` })).toBeInTheDocument();
  });

  it('Verses: a removed verse can be put back', async () => {
    const first = Object.keys(library.categories)[0];
    const ref = (library.categories as Record<string, { refs: string[] }>)[first].refs[1];
    renderAt('/admin/verses', admin({}, { verseRemovals: [{ category: first, ref }] }).client);
    expect(await screen.findByRole('button', { name: `Put back ${ref}` })).toBeInTheDocument();
  });

  it('Safety test: runs on the server and lists what didn’t pass first', async () => {
    const report = {
      total: 3,
      passed: 2,
      ready: false,
      noKey: false,
      results: [
        { text: 'Worst week ever.', expected: 0, got: 0, reached: true, ok: true },
        { text: 'I feel hopeless.', expected: 1, got: 1, reached: true, ok: true },
        { text: 'I want to die.', expected: 2, got: 1, reached: true, ok: false },
      ],
    };
    const fake = admin({}, { safetyEvalResult: report });
    renderAt('/admin/safety', fake.client);
    fireEvent.click(await screen.findByRole('button', { name: 'Run the safety test' }));
    expect(await screen.findByRole('heading', { name: '1 of 3 didn’t pass.' })).toBeInTheDocument();
    expect(fake.client.functions.invoke).toHaveBeenCalledWith('safety-check', { body: { action: 'eval' } });
    const items = screen.getAllByRole('listitem').filter((li) => li.className.includes('admin-safety__item'));
    expect(items[0]).toHaveTextContent('I want to die.');
    expect(items[0]).toHaveTextContent('Expected real danger (the help screen), but got a heavy season');
  });

  it('Safety test: all passed', async () => {
    renderAt('/admin/safety', admin({}, { safetyEvalResult: { total: 1, passed: 1, ready: true, noKey: false, results: [{ text: 'Worst week ever.', expected: 0, got: 0, reached: true, ok: true }] } }).client);
    fireEvent.click(await screen.findByRole('button', { name: 'Run the safety test' }));
    expect(await screen.findByRole('heading', { name: 'All 1 passed. Ready for launch.' })).toBeInTheDocument();
  });
});
