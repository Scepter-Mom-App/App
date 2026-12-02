import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderAt } from './renderApp';
import { fakeSupabase, type JournalRowFake } from './fakeSupabase';
import { journalAsText } from '../lib/journalExport';
import type { Entry } from '../lib/journal';

const ONBOARDED = { first_name: 'Ruth', onboarded_at: '2026-12-01T00:00:00Z' };
const entry = (over: Partial<JournalRowFake> = {}): JournalRowFake => ({
  id: 'j1',
  entry_date: '2026-11-20',
  prompt: 'What is on your heart right now?',
  verse_ref: 'Psalm 46:1',
  body: 'Prayed for a new job.',
  locked: false,
  highlights: [],
  answered_at: null,
  answered_note: null,
  ...over,
});

let shared: File[] = [];
beforeEach(() => {
  shared = [];
  Object.assign(navigator, {
    canShare: () => true,
    share: vi.fn(async (d: { files: File[] }) => {
      shared = d.files;
    }),
  });
});
afterEach(() => {
  delete (navigator as { canShare?: unknown }).canShare;
  delete (navigator as { share?: unknown }).share;
});

describe('journal export (text)', () => {
  it('includes every entry, oldest first, with date, verse, prompt, words and answered notes', () => {
    const text = journalAsText(
      [
        entry() as Entry,
        entry({ id: 'j2', entry_date: '2026-11-21', body: 'Grateful today.', locked: true, answered_at: '2026-11-30T12:00:00Z', answered_note: 'Got the job' }) as Entry,
      ],
      new Date(2026, 11, 2),
    );
    expect(text).toContain('My Scepter journal');
    expect(text).toContain('2 entries');
    expect(text.indexOf('Prayed for a new job.')).toBeLessThan(text.indexOf('Grateful today.'));
    expect(text).toContain('Verse: Psalm 46:1 (World English Bible)');
    expect(text).toContain('Prompt: What is on your heart right now?');
    expect(text).toContain('(locked)');
    expect(text).toContain('Answered on November 30, 2026: Got the job');
  });
});

describe('Export my journal (Settings)', () => {
  it('lets a member export all her entries as a file made on her phone', async () => {
    const user = userEvent.setup();
    const fake = fakeSupabase({
      signedIn: true,
      profile: ONBOARDED,
      subscription: { status: 'active', plan: 'yearly' },
      journal: [entry(), entry({ id: 'j2', entry_date: '2026-11-25', body: 'Second' })],
    });
    renderAt('/settings', fake.client);
    expect(await screen.findByText(/Nothing is sent anywhere/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Export my journal' }));
    expect(shared).toHaveLength(1);
    expect(shared[0].name).toMatch(/^Scepter journal \d{4}-\d{2}-\d{2}\.txt$/);
    const text = await shared[0].text();
    expect(text).toContain('Prayed for a new job.');
    expect(text).toContain('Second');
    expect(fake.invoke).not.toHaveBeenCalled(); // nothing sent to any server function
  });

  it('is available to a former member (read-only journal)', async () => {
    renderAt('/settings', fakeSupabase({ signedIn: true, profile: ONBOARDED, subscription: { status: 'canceled' }, journal: [entry()] }).client);
    expect(await screen.findByRole('button', { name: 'Export my journal' })).toBeInTheDocument();
  });

  it('is not shown to someone who has never been a member', async () => {
    renderAt('/settings', fakeSupabase({ signedIn: true, profile: ONBOARDED }).client);
    await screen.findByText(/Not a member yet/);
    expect(screen.queryByRole('button', { name: 'Export my journal' })).toBeNull();
  });

  it('says so when there is nothing to export', async () => {
    const user = userEvent.setup();
    renderAt('/settings', fakeSupabase({ signedIn: true, profile: ONBOARDED, subscription: { status: 'trialing', plan: 'monthly' } }).client);
    await user.click(await screen.findByRole('button', { name: 'Export my journal' }));
    expect(await screen.findByText('There are no entries to export yet.')).toBeInTheDocument();
  });
});
