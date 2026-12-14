import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderAt } from './renderApp';
import { fakeSupabase, type JournalRowFake, type PrayerRowFake } from './fakeSupabase';
import { localDate } from '../lib/dates';
import { addHighlight, normalize, removeHighlight, segments } from '../lib/highlights';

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

  it('offers three ways to start: Today, My story (only with personalization) and Free write', async () => {
    renderAt('/journal', fakeSupabase({ subscription: MEMBER, signedIn: true, profile: ONBOARDED }).client);
    expect(await screen.findByRole('link', { name: /^Today/ })).toHaveAttribute('href', '/journal/new/today');
    expect(screen.getByRole('link', { name: /^Free write/ })).toHaveAttribute('href', '/journal/new/free');
    expect(screen.queryByRole('link', { name: /^My story/ })).toBeNull();
  });

  it('shows My story when personalization is on', async () => {
    renderAt('/journal', fakeSupabase({ subscription: MEMBER, signedIn: true, profile: { ...ONBOARDED, personalization_enabled: true } }).client);
    expect(await screen.findByRole('link', { name: /^My story/ })).toHaveAttribute('href', '/journal/new/story');
  });

  it('walks through the four movements, one per screen, and saves her word and prayer request', async () => {
    const user = userEvent.setup();
    const fake = fakeSupabase({ subscription: MEMBER, signedIn: true, profile: ONBOARDED, prayers: [prayerToday] });
    renderAt('/journal/new/today', fake.client);

    // 1. COME
    expect(await screen.findByRole('heading', { name: 'How are you, honestly?' })).toBeInTheDocument();
    expect(screen.getByText('1 of 4')).toBeInTheDocument();
    await user.type(screen.getByLabelText('One line is plenty'), 'Scared about the doctor visit.');
    await user.click(screen.getByRole('button', { name: 'Continue' }));

    // 2. LINGER: today's verse in full; she taps the word that stays with her.
    expect(await screen.findByRole('heading', { name: 'Why this word, with what’s making you afraid?' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'trust' }));
    expect(screen.getByRole('button', { name: 'trust' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Your word: trust')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Skip' }));

    // 3. ASK, with "Mark as prayer request"
    expect(await screen.findByRole('heading', { name: /What fear are you laying down/ })).toBeInTheDocument();
    await user.type(screen.getByLabelText('Your answer (optional)'), 'Please let the tests be clear.');
    await user.click(screen.getByRole('button', { name: /^Mark as prayer request/ }));
    await user.click(screen.getByRole('button', { name: 'Continue' }));

    // 4. RISE, then lock and save
    expect(await screen.findByRole('heading', { name: /What truth will you hold onto/ })).toBeInTheDocument();
    await user.type(screen.getByLabelText('Your answer (optional)'), 'He is with me.');
    await user.click(screen.getByRole('button', { name: /^Lock this entry/ }));
    await user.click(screen.getByRole('button', { name: 'Save entry' }));

    expect(fake.journalInsert).toHaveBeenCalledWith(
      expect.objectContaining({
        entry_date: today,
        verse_ref: 'Psalm 56:3-4',
        body: 'Scared about the doctor visit.\n\nPlease let the tests be clear.\n\nHe is with me.',
        locked: true,
        mode: 'today',
        kind: 'ask',
        linger_word: 'trust',
        categories: ['fear'],
        sections: [
          { key: 'come', prompt: 'How are you, honestly?', length: 30 },
          { key: 'ask', prompt: expect.stringMatching(/^What fear/), length: 30 },
          { key: 'rise', prompt: expect.stringMatching(/^What truth/), length: 14 },
        ],
      }),
    );
    expect(fake.words).toEqual([expect.objectContaining({ word: 'trust', verse_ref: 'Psalm 56:3-4', entry_id: 'j1' })]);
    expect(fake.requests).toEqual([expect.objectContaining({ body: 'Please let the tests be clear.', entry_id: 'j1' })]);

    // She lands on her entry: each answer under its question, her word above.
    await waitFor(() => expect(screen.getByText('Saved.')).toBeInTheDocument(), { timeout: 5000 });
    expect(screen.getByText('How are you, honestly?')).toBeInTheDocument();
    expect(screen.getByText('He is with me.')).toBeInTheDocument();
    expect(screen.getByText('trust', { selector: '.entry-word' })).toBeInTheDocument();
  });

  it('one line anywhere is a complete entry; an empty one asks gently for a line', async () => {
    const user = userEvent.setup();
    const fake = fakeSupabase({ subscription: MEMBER, signedIn: true, profile: ONBOARDED });
    renderAt('/journal/new/today', fake.client);
    await screen.findByRole('heading', { name: 'How are you, honestly?' });
    for (let i = 0; i < 3; i++) await user.click(screen.getByRole('button', { name: 'Skip' }));
    await user.click(screen.getByRole('button', { name: 'Save entry' }));
    expect(await screen.findByText(/Write one line anywhere/)).toBeInTheDocument();
    expect(fake.journalInsert).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText('Your answer (optional)'), 'Still here.');
    await user.click(screen.getByRole('button', { name: 'Save entry' }));
    expect(fake.journalInsert).toHaveBeenCalledWith(expect.objectContaining({ body: 'Still here.', sections: [expect.objectContaining({ key: 'rise' })] }));
  });

  it('on a celebrating day, ASK becomes THANK and her answer is kept as an answered prayer', async () => {
    const user = userEvent.setup();
    const win = { ...prayerToday, categories: ['win'], verse_category: 'win', celebration: true };
    const fake = fakeSupabase({ subscription: MEMBER, signedIn: true, profile: ONBOARDED, prayers: [win] });
    renderAt('/journal/new/today', fake.client);
    await screen.findByRole('heading', { name: 'How are you, honestly?' });
    await user.click(screen.getByRole('button', { name: 'Skip' }));
    await user.click(screen.getByRole('button', { name: 'Skip' }));
    expect(screen.getByText('Thank')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /^What did He do\?/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Mark as prayer request/ })).toBeNull();
    await user.type(screen.getByLabelText('Your answer (optional)'), 'The car got fixed for free.');
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    await user.click(screen.getByRole('button', { name: 'Save entry' }));
    expect(fake.journalInsert).toHaveBeenCalledWith(expect.objectContaining({ kind: 'thank', answered_at: expect.any(String) }));
  });

  it('lets her write more than one entry a day', async () => {
    const user = userEvent.setup();
    const fake = fakeSupabase({ subscription: MEMBER, signedIn: true, profile: ONBOARDED, journal: [entry({ entry_date: today, body: 'Morning entry.' })] });
    renderAt('/journal/new/free', fake.client);
    await user.type(await screen.findByLabelText('Write freely.'), 'Evening entry.');
    await user.click(screen.getByRole('button', { name: 'Save entry' }));
    await waitFor(() => expect(fake.journal.map((e) => e.body)).toEqual(['Morning entry.', 'Evening entry.']), { timeout: 5000 });
    // Saving opens the new entry; wait for that page before going back.
    await screen.findByText('Evening entry.', { selector: ':not(textarea)' }, { timeout: 5000 });
    await user.click(await screen.findByRole('link', { name: 'Back to journal' }));
    const list = await screen.findByRole('list');
    expect(within(list).getAllByText(/^Today · /)).toHaveLength(2);
  });

  it('Free write: a blank page with today’s verse at the top', async () => {
    renderAt('/journal/new/free', fakeSupabase({ subscription: MEMBER, signedIn: true, profile: ONBOARDED, prayers: [prayerToday] }).client);
    expect(await screen.findByLabelText('Write freely.')).toBeInTheDocument();
    expect(screen.getByText('Psalm 56:3-4')).toBeInTheDocument();
  });

  it('uses the AI’s varied prompts when the service answers, with the AI note', async () => {
    const prompts = { kind: 'ask', come: 'How are you, honestly?', linger: 'Why does this word catch you today?', third: 'What are you setting down, and what are you asking for?', rise: 'What will you hold onto today?' };
    const user = userEvent.setup();
    renderAt('/journal/new/today', fakeSupabase({ subscription: MEMBER, signedIn: true, profile: ONBOARDED, journalPromptsResult: { prompts, source: 'ai' } }).client);
    await screen.findByRole('heading', { name: 'How are you, honestly?' });
    await user.click(screen.getByRole('button', { name: 'Skip' }));
    expect(screen.getByRole('heading', { name: 'Why does this word catch you today?' })).toBeInTheDocument();
    expect(screen.getByText('Written with AI, grounded in Scripture.')).toBeInTheDocument();
  });

  // SAFETY AND LEGAL 1: every entry gets the safety-only check, locked or not, personalization on or off.
  it('Level 2 in a locked entry with personalization off still shows the support screen', async () => {
    const user = userEvent.setup();
    const fake = fakeSupabase({ subscription: MEMBER, signedIn: true, profile: { ...ONBOARDED, personalization_enabled: false }, safetyResult: 2 });
    renderAt('/journal/new/free', fake.client);
    await user.type(await screen.findByRole('textbox'), 'I don’t want to wake up tomorrow');
    await user.click(screen.getByRole('button', { name: /^Lock this entry/ }));
    await user.click(screen.getByRole('button', { name: 'Save entry' }));
    expect(await screen.findByText(/Thank you for telling us/)).toBeInTheDocument();
    expect(fake.invoke).toHaveBeenCalledWith('safety-check', { body: { text: 'I don’t want to wake up tomorrow' } });
    expect(fake.journal[0]).toMatchObject({ locked: true, safety_level: 2 });
    // "I'm safe, take me back" returns her to her entry, saved, no follow-up.
    await user.click(screen.getByRole('button', { name: 'I’m safe, take me back' }));
    expect(await screen.findByText('I don’t want to wake up tomorrow')).toBeInTheDocument();
    expect(screen.queryByText(/Thank you for telling us/)).toBeNull();
  });

  it('Level 0 never shows the support screen or the quiet line', async () => {
    const user = userEvent.setup();
    const fake = fakeSupabase({ subscription: MEMBER, signedIn: true, profile: ONBOARDED, safetyResult: 0 });
    renderAt('/journal/new/free', fake.client);
    await user.type(await screen.findByRole('textbox'), 'Worst week ever. This laundry is killing me.');
    await user.click(screen.getByRole('button', { name: 'Save entry' }));
    await waitFor(() => expect(screen.getByText('Saved.')).toBeInTheDocument(), { timeout: 5000 });
    expect(screen.queryByText(/Thank you for telling us/)).toBeNull();
    expect(screen.queryByText(/Help is one tap away/)).toBeNull();
  });

  it('Level 1: one quiet line under the entry, never a separate screen', async () => {
    const user = userEvent.setup();
    renderAt('/journal/new/free', fakeSupabase({ subscription: MEMBER, signedIn: true, profile: ONBOARDED, safetyResult: 1 }).client);
    await user.type(await screen.findByRole('textbox'), 'What is the point of any of it.');
    await user.click(screen.getByRole('button', { name: 'Save entry' }));
    expect(await screen.findByRole('link', { name: 'Help is one tap away.' })).toHaveAttribute('href', '/support');
    expect(screen.queryByText(/Thank you for telling us/)).toBeNull();
  });

  it('if the safety check can’t be reached, clear danger phrases still bring up support', async () => {
    const user = userEvent.setup();
    renderAt('/journal/new/free', fakeSupabase({ subscription: MEMBER, signedIn: true, profile: ONBOARDED, safetyResult: new Error('offline') }).client);
    await user.type(await screen.findByRole('textbox'), 'I want to die');
    await user.click(screen.getByRole('button', { name: 'Save entry' }));
    expect(await screen.findByText(/Thank you for telling us/)).toBeInTheDocument();
  });

  it('tells her clearly that every entry gets the safety check', async () => {
    renderAt('/journal/new/free', fakeSupabase({ subscription: MEMBER, signedIn: true, profile: ONBOARDED }).client);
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

    renderAt('/journal/new/free', fakeSupabase({ subscription: MEMBER, signedIn: true, profile: ONBOARDED }).client);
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
    renderAt('/journal/e/j1', fake.client);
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
    renderAt('/journal/e/j1', fake.client);
    await user.click(await screen.findByRole('button', { name: 'Lock' }));
    expect(fake.journalUpdate).toHaveBeenCalledWith({ locked: true });
    expect(await screen.findByRole('button', { name: 'Unlock' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('deletes an entry only after she confirms', async () => {
    const user = userEvent.setup();
    const fake = fakeSupabase({ subscription: MEMBER, signedIn: true, profile: ONBOARDED, journal: [entry()] });
    renderAt('/journal/e/j1', fake.client);
    await user.click(await screen.findByRole('button', { name: 'Delete this entry' }));
    expect(fake.journalDelete).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Delete entry' }));
    expect(fake.journalDelete).toHaveBeenCalled();
    expect(fake.journal).toHaveLength(0);
  });

  it('shows saved highlights', async () => {
    renderAt('/journal/e/j1', fakeSupabase({ subscription: MEMBER, signedIn: true, profile: ONBOARDED, journal: [entry({ highlights: [[0, 6]] })] }).client);
    const mark = await screen.findByText('Prayed');
    expect(mark.tagName).toBe('MARK');
  });
});

describe('four-movement entries, prayer requests and words', () => {
  const sectioned = entry({
    id: 'j1',
    body: 'Tired.\n\nHelp me rest.',
    verse_ref: 'Psalm 56:3-4',
    linger_word: 'trust',
    mode: 'today',
    kind: 'ask',
    sections: [
      { key: 'come', prompt: 'How are you, honestly?', length: 6 },
      { key: 'ask', prompt: 'What are you asking for?', length: 13 },
    ],
    highlights: [[8, 12]],
  });

  it('shows each answer under its question, with highlights in the right place', async () => {
    renderAt('/journal/e/j1', fakeSupabase({ subscription: MEMBER, signedIn: true, profile: ONBOARDED, journal: [sectioned] }).client);
    expect(await screen.findByText('What are you asking for?')).toBeInTheDocument();
    expect(screen.getByText('How are you, honestly?')).toBeInTheDocument();
    const mark = screen.getByText('Help');
    expect(mark.tagName).toBe('MARK');
    expect(screen.getByText('trust', { selector: '.entry-word' })).toBeInTheDocument();
  });

  it('old links by date open the journal', async () => {
    renderAt('/journal/2026-11-20', fakeSupabase({ subscription: MEMBER, signedIn: true, profile: ONBOARDED }).client);
    expect(await screen.findByText('Your journal is private. Only you can read it.')).toBeInTheDocument();
  });

  it('Level 2 in a four-movement entry shows the support screen, then returns to the entry', async () => {
    const user = userEvent.setup();
    const fake = fakeSupabase({ subscription: MEMBER, signedIn: true, profile: ONBOARDED, safetyResult: 2 });
    renderAt('/journal/new/today', fake.client);
    await user.type(await screen.findByLabelText('One line is plenty'), 'I want to die');
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    for (let i = 0; i < 2; i++) await user.click(screen.getByRole('button', { name: 'Skip' }));
    await user.click(screen.getByRole('button', { name: 'Save entry' }));
    expect(await screen.findByText(/Thank you for telling us/)).toBeInTheDocument();
    expect(fake.journal[0]).toMatchObject({ safety_level: 2 });
    await user.click(screen.getByRole('button', { name: 'I’m safe, take me back' }));
    expect(await screen.findByText('I want to die')).toBeInTheDocument();
    expect(screen.queryByText(/Thank you for telling us/)).toBeNull();
  });

  it('lists prayer requests; marking one answered keeps it under Answered prayers', async () => {
    const user = userEvent.setup();
    const fake = fakeSupabase({
      subscription: MEMBER,
      signedIn: true,
      profile: ONBOARDED,
      requests: [{ id: 'r1', body: 'A steady job.', entry_id: 'j1', answered_at: null, answered_note: null, created_at: '2026-11-20T12:00:00Z' }],
    });
    renderAt('/journal/requests', fake.client);
    expect(await screen.findByText('A steady job.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Answered' }));
    await user.type(screen.getByLabelText('How was this prayer answered? (optional)'), 'Hired on Monday!');
    await user.click(screen.getByRole('button', { name: 'Mark as answered' }));
    expect(await screen.findByText('Hired on Monday!')).toBeInTheDocument();
    expect(fake.requests[0]).toMatchObject({ answered_at: expect.any(String), answered_note: 'Hired on Monday!' });

    await user.click(screen.getByRole('link', { name: 'Back to journal' }));
    await user.click(await screen.findByRole('link', { name: 'Answered prayers' }));
    expect(await screen.findByText('Hired on Monday!')).toBeInTheDocument();
    expect(screen.getByText(/Your prayer request: “A steady job\.”/)).toBeInTheDocument();
  });

  it('keeps the words she tapped, linked to their entry', async () => {
    renderAt(
      '/journal/words',
      fakeSupabase({
        subscription: MEMBER,
        signedIn: true,
        profile: ONBOARDED,
        words: [{ id: 'w1', word: 'trust', verse_ref: 'Psalm 56:3-4', entry_id: 'j1', created_at: '2026-11-20T12:00:00Z' }],
      }).client,
    );
    expect(await screen.findByText('trust')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open entry' })).toHaveAttribute('href', '/journal/e/j1');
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
    expect(await screen.findByRole('link', { name: /^Free write/ })).toBeInTheDocument();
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
    renderAt('/journal/e/j1', fake.client);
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
