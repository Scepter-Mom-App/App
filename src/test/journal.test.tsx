import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderAt } from './renderApp';
import { fakeSupabase, type JournalRowFake, type PrayerRowFake } from './fakeSupabase';
import { localDate } from '../lib/dates';
import { addHighlight, normalize, removeHighlight, segments } from '../lib/highlights';
import { JOURNAL_PROMPTS, promptFor } from '../data/journalPrompts';

const ONBOARDED = { first_name: 'Ruth', onboarded_at: '2026-12-01T00:00:00Z' };
const MEMBER = { status: 'active', plan: 'yearly' };
const today = localDate();
const prayerToday: PrayerRowFake = {
  id: 'p1',
  prayer_date: today,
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
};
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

afterEach(() => {
  delete (window as unknown as Record<string, unknown>).webkitSpeechRecognition;
});

describe('journal', () => {
  it('is one tap from the top of every screen once she is set up', async () => {
    renderAt('/', fakeSupabase({ subscription: MEMBER, signedIn: true, profile: ONBOARDED }).client);
    expect(await screen.findByRole('link', { name: 'Journal' })).toHaveAttribute('href', '/journal');
  });

  it('offers a gentle prompt tied to today’s verse and saves the entry', async () => {
    const user = userEvent.setup();
    const fake = fakeSupabase({ subscription: MEMBER, signedIn: true, profile: ONBOARDED, prayers: [prayerToday] });
    renderAt('/journal', fake.client);
    const prompt = promptFor('fear', today);
    expect(JOURNAL_PROMPTS.fear).toContain(prompt);
    const box = await screen.findByLabelText(prompt);
    expect(await screen.findByText('Psalm 56:3-4')).toBeInTheDocument();
    await user.type(box, 'Scared about the doctor visit.');
    await user.click(screen.getByRole('button', { name: /^Lock this entry/ }));
    await user.click(screen.getByRole('button', { name: 'Save entry' }));
    expect(fake.journalInsert).toHaveBeenCalledWith({
      user_id: expect.any(String),
      entry_date: today,
      prompt,
      verse_ref: 'Psalm 56:3-4',
      body: 'Scared about the doctor visit.',
      locked: true,
    });
    expect(await screen.findByText('Saved.')).toBeInTheDocument();
    expect(screen.getByText('Your journal is private. Only you can read it.')).toBeInTheDocument();
    // Today's entry appears in the list right away, ready to open for highlighting.
    const list = screen.getByRole('list');
    expect(within(list).getByText(/^Today · /)).toBeInTheDocument();
    expect(within(list).getByRole('link')).toHaveAttribute('href', `/journal/${today}`);
  });

  // SAFETY AND LEGAL 1: every entry gets the safety-only check, locked or not, personalization on or off.
  it('Level 2 in a locked entry with personalization off still shows the support screen', async () => {
    const user = userEvent.setup();
    const fake = fakeSupabase({ subscription: MEMBER, signedIn: true, profile: { ...ONBOARDED, personalization_enabled: false }, safetyResult: 2 });
    renderAt('/journal', fake.client);
    await user.type(await screen.findByRole('textbox'), 'I don’t want to wake up tomorrow');
    await user.click(screen.getByRole('button', { name: /^Lock this entry/ }));
    await user.click(screen.getByRole('button', { name: 'Save entry' }));
    expect(await screen.findByText(/Thank you for telling us/)).toBeInTheDocument();
    expect(fake.invoke).toHaveBeenCalledWith('safety-check', { body: { text: 'I don’t want to wake up tomorrow' } });
    expect(fake.journal[0]).toMatchObject({ locked: true, safety_level: 2 });
    // "I'm safe, take me back" returns her to her journal, entry saved, no follow-up.
    await user.click(screen.getByRole('button', { name: 'I’m safe, take me back' }));
    expect(await screen.findByText('Your journal is private. Only you can read it.')).toBeInTheDocument();
    expect(screen.queryByText(/Thank you for telling us/)).toBeNull();
  });

  it('Level 0 never shows the support screen or the quiet line', async () => {
    const user = userEvent.setup();
    const fake = fakeSupabase({ subscription: MEMBER, signedIn: true, profile: ONBOARDED, safetyResult: 0 });
    renderAt('/journal', fake.client);
    await user.type(await screen.findByRole('textbox'), 'Worst week ever. This laundry is killing me.');
    await user.click(screen.getByRole('button', { name: 'Save entry' }));
    expect(await screen.findByText('Saved.')).toBeInTheDocument();
    expect(screen.queryByText(/Thank you for telling us/)).toBeNull();
    expect(screen.queryByText(/Help is one tap away/)).toBeNull();
  });

  it('Level 1: one quiet line under the entry, never a separate screen', async () => {
    const user = userEvent.setup();
    renderAt('/journal', fakeSupabase({ subscription: MEMBER, signedIn: true, profile: ONBOARDED, safetyResult: 1 }).client);
    await user.type(await screen.findByRole('textbox'), 'What is the point of any of it.');
    await user.click(screen.getByRole('button', { name: 'Save entry' }));
    expect(await screen.findByRole('link', { name: 'Help is one tap away.' })).toHaveAttribute('href', '/support');
    expect(screen.queryByText(/Thank you for telling us/)).toBeNull();
  });

  it('if the safety check can’t be reached, clear danger phrases still bring up support', async () => {
    const user = userEvent.setup();
    renderAt('/journal', fakeSupabase({ subscription: MEMBER, signedIn: true, profile: ONBOARDED, safetyResult: new Error('offline') }).client);
    await user.type(await screen.findByRole('textbox'), 'I want to die');
    await user.click(screen.getByRole('button', { name: 'Save entry' }));
    expect(await screen.findByText(/Thank you for telling us/)).toBeInTheDocument();
  });

  it('tells her clearly that every entry gets the safety check', async () => {
    renderAt('/journal', fakeSupabase({ subscription: MEMBER, signedIn: true, profile: ONBOARDED }).client);
    expect(await screen.findByText(/Every entry, locked or not, gets a private safety check/)).toBeInTheDocument();
  });

  it('turns speech into text with the phone’s speech recognition, never recording audio', async () => {
    const user = userEvent.setup();
    let instance: { onresult: (e: unknown) => void; onend: () => void } | null = null;
    class FakeRecognition {
      lang = '';
      continuous = false;
      interimResults = true;
      onresult: ((e: unknown) => void) | null = null;
      onend: (() => void) | null = null;
      onerror = null;
      start() {
        instance = this as never;
      }
      stop() {
        this.onend?.();
      }
    }
    (window as unknown as Record<string, unknown>).webkitSpeechRecognition = FakeRecognition;
    const getUserMedia = vi.fn();
    Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia }, configurable: true });

    renderAt('/journal', fakeSupabase({ subscription: MEMBER, signedIn: true, profile: ONBOARDED }).client);
    await user.click(await screen.findByRole('button', { name: 'Speak instead' }));
    expect(screen.getByText(/No audio is recorded/)).toBeInTheDocument();
    instance!.onresult({ resultIndex: 0, results: [{ isFinal: true, 0: { transcript: 'thank you for today' } }] });
    expect(await screen.findByDisplayValue('thank you for today')).toBeInTheDocument();
    expect(getUserMedia).not.toHaveBeenCalled();
  });

  it('lists past entries with their lock and answered status', async () => {
    renderAt(
      '/journal',
      fakeSupabase({
        signedIn: true,
        profile: ONBOARDED,
        journal: [entry({ locked: true }), entry({ id: 'j2', entry_date: '2026-11-21', body: 'Grateful', answered_at: '2026-11-30T00:00:00Z' })],
      }).client,
    );
    const list = await screen.findByRole('list');
    expect(within(list).getByText('Locked')).toBeInTheDocument();
    expect(within(list).getByText('Answered')).toBeInTheDocument();
  });

  it('marks an entry answered with a note, and shows it under Answered prayers', async () => {
    const user = userEvent.setup();
    const fake = fakeSupabase({ subscription: MEMBER, signedIn: true, profile: ONBOARDED, journal: [entry()] });
    renderAt('/journal/2026-11-20', fake.client);
    await user.click(await screen.findByRole('button', { name: 'Answered' }));
    await user.type(screen.getByLabelText('How was this prayer answered? (optional)'), 'I got the job!');
    await user.click(screen.getByRole('button', { name: 'Mark as answered' }));
    expect(fake.journalUpdate).toHaveBeenCalledWith({ answered_at: expect.any(String), answered_note: 'I got the job!' });
    expect(await screen.findByText('I got the job!')).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'Back to journal' }));
    await user.click(await screen.findByRole('link', { name: 'Answered prayers' }));
    expect(await screen.findByText('I got the job!')).toBeInTheDocument();
  });

  it('locks and unlocks an entry', async () => {
    const user = userEvent.setup();
    const fake = fakeSupabase({ subscription: MEMBER, signedIn: true, profile: ONBOARDED, journal: [entry()] });
    renderAt('/journal/2026-11-20', fake.client);
    await user.click(await screen.findByRole('button', { name: 'Lock' }));
    expect(fake.journalUpdate).toHaveBeenCalledWith({ locked: true });
    expect(await screen.findByRole('button', { name: 'Unlock' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('deletes an entry only after she confirms', async () => {
    const user = userEvent.setup();
    const fake = fakeSupabase({ subscription: MEMBER, signedIn: true, profile: ONBOARDED, journal: [entry()] });
    renderAt('/journal/2026-11-20', fake.client);
    await user.click(await screen.findByRole('button', { name: 'Delete this entry' }));
    expect(fake.journalDelete).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Delete entry' }));
    expect(fake.journalDelete).toHaveBeenCalled();
    expect(fake.journal).toHaveLength(0);
  });

  it('shows saved highlights', async () => {
    renderAt('/journal/2026-11-20', fakeSupabase({ subscription: MEMBER, signedIn: true, profile: ONBOARDED, journal: [entry({ highlights: [[0, 6]] })] }).client);
    const mark = await screen.findByText('Prayed');
    expect(mark.tagName).toBe('MARK');
  });
});

describe('journal and membership (Barbara, 2026-12-02)', () => {
  it('is locked, with an invitation, for a mom who has not joined yet', async () => {
    renderAt('/journal', fakeSupabase({ signedIn: true, profile: ONBOARDED }).client);
    expect(await screen.findByText('Your journal is part of Scepter membership.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'See membership' })).toHaveAttribute('href', '/membership');
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('is fully open during a free trial', async () => {
    renderAt('/journal', fakeSupabase({ signedIn: true, profile: ONBOARDED, subscription: { status: 'trialing', plan: 'yearly' } }).client);
    expect(await screen.findByRole('button', { name: 'Save entry' })).toBeInTheDocument();
  });

  it('is read only after membership ends: entries listed, no writing', async () => {
    renderAt('/journal', fakeSupabase({ signedIn: true, profile: ONBOARDED, subscription: { status: 'canceled' }, journal: [entry()] }).client);
    expect(await screen.findByText(/Your membership has ended\. You can still read and delete your entries/)).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.getByText('Prayed for a new job.')).toBeInTheDocument();
  });

  it('an ended membership can still open and delete an entry, but not edit, lock or highlight it', async () => {
    const user = userEvent.setup();
    const fake = fakeSupabase({ signedIn: true, profile: ONBOARDED, subscription: { status: 'canceled' }, journal: [entry()] });
    renderAt('/journal/2026-11-20', fake.client);
    expect(await screen.findByText(/this entry is read only/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Lock' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Answered' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Delete this entry' }));
    await user.click(screen.getByRole('button', { name: 'Delete entry' }));
    expect(fake.journal).toHaveLength(0);
  });
});

describe('highlight ranges', () => {
  it('merges overlapping ranges and clamps to the text', () => {
    expect(normalize([[5, 10], [0, 3], [8, 20], [-4, 1]], 15)).toEqual([[0, 3], [5, 15]]);
  });
  it('adds and removes highlights', () => {
    const h = addHighlight([[0, 5]], [3, 8], 20);
    expect(h).toEqual([[0, 8]]);
    expect(removeHighlight(h, [2, 4], 20)).toEqual([[0, 2], [4, 8]]);
  });
  it('splits text into highlighted and plain segments without changing it', () => {
    const segs = segments('Lord, help me today.', [[0, 4]]);
    expect(segs.map((s) => s.text).join('')).toBe('Lord, help me today.');
    expect(segs[0]).toEqual({ text: 'Lord', start: 0, highlighted: true });
  });
});
