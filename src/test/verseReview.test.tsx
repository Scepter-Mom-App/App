// Barbara, 2026-12-13: only verses she approved are shown; topics without one are hidden; "About this verse"
// shows the line she approved, on the daily prayer only.
import { describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderAt } from './renderApp';
import { fakeSupabase, type PrayerRowFake } from './fakeSupabase';
import { localDate } from '../lib/dates';
import { AboutVerse } from '../components/AboutVerse';
import { keptRefs, setVerseApprovals, setVerseRemovals, topicHasVerses } from '../lib/verseRemovals';
import { nightPlan, nightScript } from '../lib/night';
import { verseForDay } from '../lib/journalDay';
import { offlinePrayer } from '../lib/prayer';
import notesFile from '../data/verse-notes.json';
import library from '../data/verse-library.json';

const NOTES: Record<string, string> = notesFile.notes;
const ONBOARDED = { first_name: 'Ruth', onboarded_at: '2026-12-01T00:00:00Z', heart_categories: ['exhaustion'] };
const row = (over: Partial<PrayerRowFake> = {}): PrayerRowFake => ({
  id: 'p1',
  prayer_date: localDate(),
  categories: ['exhaustion'],
  verse_category: 'exhaustion',
  verse_ref: 'Psalm 4:8',
  prayer: 'Lord, thank you for rest tonight. Amen.',
  step: 'Drink a glass of water.',
  source: 'ai',
  celebration: false,
  saved: false,
  rating: null,
  rating_note: null,
  ...over,
});

describe('approved verses only, in the app', () => {
  it('topics without an approved verse are hidden from “What’s on your heart today?”', async () => {
    const others = Object.entries(library.categories).filter(([id]) => id !== 'fear').flatMap(([, c]) => c.refs);
    const fear = library.categories.fear.refs.find((r) => !others.includes(r))!;
    const approvals = [{ ref: fear, note: NOTES[fear] }];
    renderAt('/', fakeSupabase({ signedIn: true, profile: ONBOARDED, verseApprovals: approvals }).client);
    expect(await screen.findByRole('button', { name: 'Fear and anxiety' })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Money stress' })).not.toBeInTheDocument());
    expect(topicHasVerses('money')).toBe(false);
  });

  it('with nothing approved yet she sees a calm line, not unreviewed verses', async () => {
    renderAt('/', fakeSupabase({ signedIn: true, profile: ONBOARDED, verseApprovals: [] }).client);
    expect(await screen.findByText(/still being prepared/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Pray with me' })).not.toBeInTheDocument();
  });

  it('removed verses and unapproved verses are both left out', () => {
    const [a, b, c] = library.categories.rest.refs;
    setVerseApprovals([{ ref: a }, { ref: b }]);
    setVerseRemovals([{ category: 'rest', ref: b }]);
    expect(keptRefs('rest')).toEqual([a]);
    expect(keptRefs('rest')).not.toContain(c);
  });

  it('no approved verse: no journal verse, no night verse (the breaths go straight to the prayer), no offline prayer', () => {
    setVerseApprovals([]);
    expect(verseForDay('2026-12-13')).toBe('');
    const plan = nightPlan(new Date(2026, 11, 13, 21));
    expect(plan.verse).toBeNull();
    expect(nightScript(plan, 'Rest now.').some((l) => l.stage === 2)).toBe(false);
    expect(offlinePrayer(['fear'], '2026-12-13', false)).toBeNull();
  });
});

describe('About this verse', () => {
  const ref = 'Psalm 4:8';

  it('is closed to start and opens to the line Barbara approved', async () => {
    const user = userEvent.setup();
    setVerseApprovals([{ ref }]);
    render(<AboutVerse reference={ref} />);
    const tap = screen.getByRole('button', { name: /About this verse/ });
    expect(tap).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByText(NOTES[ref])).not.toBeVisible();
    await user.click(tap);
    expect(tap).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText(NOTES[ref])).toBeVisible();
  });

  it('is hidden while the line isn’t approved, or changed since she approved it', () => {
    setVerseApprovals([]);
    const { container, rerender } = render(<AboutVerse reference={ref} />);
    expect(container).toBeEmptyDOMElement();
    setVerseApprovals([{ ref, note: 'An older line.' }]);
    rerender(<AboutVerse reference={ref} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('appears beneath the verse on the daily prayer', async () => {
    renderAt('/', fakeSupabase({ signedIn: true, profile: ONBOARDED, prayers: [row()] }).client);
    const fig = await screen.findByRole('figure');
    expect(fig).toHaveTextContent('Psalm 4:8');
    expect(fig.querySelector('.about-verse__tap')).toHaveTextContent('About this verse');
  });

  it('is never on the night prayer', async () => {
    renderAt('/night', fakeSupabase({ signedIn: true, profile: ONBOARDED }).client);
    await screen.findAllByRole('button');
    expect(screen.queryByRole('button', { name: /About this verse/ })).not.toBeInTheDocument();
  });
});
