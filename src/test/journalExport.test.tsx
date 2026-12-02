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

describe('Export my journal', () => {
  const member = (journal: JournalRowFake[] = [entry()]) =>
    fakeSupabase({ signedIn: true, profile: ONBOARDED, subscription: { status: 'active', plan: 'yearly' }, journal });

  it('is offered in Settings to members', async () => {
    renderAt('/settings', member().client);
    expect(await screen.findByRole('link', { name: 'Export my journal' })).toHaveAttribute('href', '/journal/export');
    expect(screen.getByText(/ready to save as a PDF\. Nothing is sent anywhere\./)).toBeInTheDocument();
  });

  it('is offered to a former member (read-only journal)', async () => {
    renderAt('/settings', fakeSupabase({ signedIn: true, profile: ONBOARDED, subscription: { status: 'canceled' }, journal: [entry()] }).client);
    expect(await screen.findByRole('link', { name: 'Export my journal' })).toBeInTheDocument();
  });

  it('is not offered to someone who has never been a member', async () => {
    renderAt('/settings', fakeSupabase({ signedIn: true, profile: ONBOARDED }).client);
    await screen.findByText(/Not a member yet/);
    expect(screen.queryByRole('link', { name: 'Export my journal' })).toBeNull();
  });

  it('shows a Scepter-branded journal with every entry, highlights and answered notes', async () => {
    renderAt(
      '/journal/export',
      member([
        entry({ highlights: [[0, 6]] }),
        entry({ id: 'j2', entry_date: '2026-11-25', body: 'Second entry', locked: true, answered_at: '2026-11-30T12:00:00Z', answered_note: 'Got the job' }),
      ]).client,
    );
    const doc = await screen.findByRole('article', { name: 'Your journal' });
    expect(doc).toHaveTextContent('Scepter.');
    expect(doc).toHaveTextContent('Ruth’s journal');
    expect(doc).toHaveTextContent('2 entries');
    expect(doc).toHaveTextContent('What is on your heart right now?');
    expect(doc).toHaveTextContent('Psalm 46:1 · World English Bible');
    expect(doc).toHaveTextContent('Locked');
    expect(doc).toHaveTextContent('Got the job');
    expect(screen.getByText('Prayed').tagName).toBe('MARK');
    // Oldest first
    expect(doc.textContent!.indexOf('Prayed for a new job.')).toBeGreaterThan(-1);
    expect(doc.textContent!.indexOf('Prayed for a new job.')).toBeLessThan(doc.textContent!.indexOf('Second entry'));
  });

  it('“Save as PDF” opens the print screen; nothing is sent to a server', async () => {
    const user = userEvent.setup();
    const print = vi.spyOn(window, 'print').mockImplementation(() => {});
    const fake = member();
    renderAt('/journal/export', fake.client);
    await user.click(await screen.findByRole('button', { name: 'Save as PDF' }));
    expect(print).toHaveBeenCalled();
    expect(fake.invoke).not.toHaveBeenCalled();
    print.mockRestore();
  });

  it('still offers the plain text file', async () => {
    const user = userEvent.setup();
    renderAt('/journal/export', member([entry(), entry({ id: 'j2', entry_date: '2026-11-25', body: 'Second' })]).client);
    await user.click(await screen.findByRole('button', { name: 'Download as plain text' }));
    expect(shared[0].name).toMatch(/^Scepter journal \d{4}-\d{2}-\d{2}\.txt$/);
    expect(await shared[0].text()).toContain('Second');
  });

  it('sends someone who has never been a member back to Settings', async () => {
    renderAt('/journal/export', fakeSupabase({ signedIn: true, profile: ONBOARDED }).client);
    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeInTheDocument();
  });
});
