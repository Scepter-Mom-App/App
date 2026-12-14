import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderAt } from './renderApp';
import { fakeSupabase, type JournalRowFake } from './fakeSupabase';
import { searchEntries, type Entry } from '../lib/journal';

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

describe('journal search', () => {
  it('finds every word, ignores case, accents and curly quotes', () => {
    const rows = [
      entry({ id: 'a', body: 'Trusting the Lord’s timing for the new job.' }),
      entry({ id: 'b', body: 'A long night with the baby.' }),
      entry({ id: 'c', body: 'Café with Naomi, felt peace.' }),
    ] as unknown as Entry[];
    expect(searchEntries(rows, "lord's JOB").map((h) => h.entry.id)).toEqual(['a']);
    expect(searchEntries(rows, 'cafe').map((h) => h.entry.id)).toEqual(['c']);
    expect(searchEntries(rows, 'job baby')).toEqual([]);
    expect(searchEntries(rows, '   ')).toEqual([]);
  });

  it('shows a short piece around the match', () => {
    const long = `${'Morning. '.repeat(20)}I finally rested today.${' Evening.'.repeat(20)}`;
    const [hit] = searchEntries([entry({ body: long })] as unknown as Entry[], 'rested');
    expect(hit.snippet).toContain('I finally rested today.');
    expect(hit.snippet.startsWith('…')).toBe(true);
    expect(hit.snippet.length).toBeLessThan(130);
  });

  it('searches all her entries, locked ones included, on her phone', async () => {
    const user = userEvent.setup();
    const fake = fakeSupabase({
      subscription: { status: 'active', plan: 'yearly' },
      signedIn: true,
      profile: ONBOARDED,
      journal: [
        entry({ id: 'j1', body: 'Prayed for a new job.' }),
        entry({ id: 'j2', entry_date: '2026-11-21', body: 'Worried about rent this month.', locked: true }),
      ],
    });
    renderAt('/journal', fake.client);
    await user.type(await screen.findByLabelText('Search your journal'), 'rent');
    const link = await screen.findByRole('link', { name: /Worried about rent/ });
    expect(link).toHaveAttribute('href', '/journal/e/j2');
    expect(link).toHaveTextContent('Locked');
    expect(screen.queryByRole('link', { name: /new job/ })).toBeNull();
    expect(fake.journalRange).toHaveBeenCalledWith(0, 499);

    await user.clear(screen.getByLabelText('Search your journal'));
    await user.type(screen.getByLabelText('Search your journal'), 'zzz');
    expect(await screen.findByText('Nothing found. Try a different word.')).toBeInTheDocument();
  });

  it('is there for former members, who can still read', async () => {
    const fake = fakeSupabase({ subscription: { status: 'canceled', plan: 'yearly' }, signedIn: true, profile: ONBOARDED, journal: [entry()] });
    renderAt('/journal', fake.client);
    expect(await screen.findByLabelText('Search your journal')).toBeInTheDocument();
  });
});
