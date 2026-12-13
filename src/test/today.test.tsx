import { describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderAt } from './renderApp';
import { fakeSupabase, type PrayerRowFake } from './fakeSupabase';
import { localDate } from '../lib/dates';
import fallbacks from '../data/fallback-prayers.json';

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

const okBody = (over: Partial<PrayerRowFake> = {}) => ({
  status: 'ok',
  prayer: { ...row(over), verse_text: 'In peace I will both lay myself down and sleep, for you alone, LORD, make me live in safety.' },
});

describe('daily prayer', () => {
  it('asks what is on her heart, pre-filled from last time', async () => {
    renderAt('/', fakeSupabase({ signedIn: true, profile: ONBOARDED }).client);
    expect(await screen.findByText('What’s on your heart today?')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Exhaustion' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Money stress' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('sends her choices and sentence, then shows the verse, prayer and step', async () => {
    const user = userEvent.setup();
    const fake = fakeSupabase({ signedIn: true, profile: ONBOARDED, invokeResult: okBody() });
    renderAt('/', fake.client);
    await user.click(await screen.findByRole('button', { name: 'Gratitude' }));
    await user.type(screen.getByLabelText('Anything else on your heart? (optional)'), 'Long week at work');
    await user.click(screen.getByRole('button', { name: 'Pray with me' }));

    expect(fake.invoke).toHaveBeenCalledWith('daily-prayer', {
      body: { categories: ['exhaustion', 'gratitude'], note: 'Long week at work', date: localDate() },
    });
    expect(await screen.findByText('Psalm 4:8')).toBeInTheDocument();
    expect(screen.getByText('Lord, thank you for rest tonight. Amen.')).toBeInTheDocument();
    expect(screen.getByText(/Drink a glass of water\./)).toBeInTheDocument();
  });

  it('sets LORD in small capitals', async () => {
    renderAt('/', fakeSupabase({ signedIn: true, profile: ONBOARDED, prayers: [row()] }).client);
    const fig = await screen.findByRole('figure');
    const sc = fig.querySelector('.sc');
    expect(sc).toHaveTextContent('Lord');
  });

  it('shows today’s prayer straight away if she already has one', async () => {
    const fake = fakeSupabase({ signedIn: true, profile: ONBOARDED, prayers: [row()] });
    renderAt('/', fake.client);
    expect(await screen.findByText('Lord, thank you for rest tonight. Amen.')).toBeInTheDocument();
    expect(fake.invoke).not.toHaveBeenCalled();
  });

  it('Level 2: pauses for the support screen; “I’m safe, take me back” continues to her prayer without those words', async () => {
    const user = userEvent.setup();
    const fake = fakeSupabase({ signedIn: true, profile: ONBOARDED, invokeResult: { status: 'crisis' } });
    renderAt('/', fake.client);
    await user.type(await screen.findByLabelText('Anything else on your heart? (optional)'), 'I want to die');
    await user.click(screen.getByRole('button', { name: 'Pray with me' }));
    expect(await screen.findByText(/Thank you for telling us/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Call 911' })).toBeInTheDocument();
    // Counted once the support screen has loaded (it may land just after the screen appears).
    await waitFor(() => expect(fake.raw.rpc).toHaveBeenCalledWith('record_support_shown'));

    fake.raw.functions.invoke.mockImplementation(async () => ({ data: okBody(), error: null }));
    await user.click(screen.getByRole('button', { name: 'I’m safe, take me back' }));
    expect(await screen.findByText('Lord, thank you for rest tonight. Amen.')).toBeInTheDocument();
    const last = fake.invoke.mock.calls.at(-1) as unknown as [string, { body: { note?: string } }];
    expect(last[0]).toBe('daily-prayer');
    expect(last[1].body.note).toBeUndefined();
  });

  it('Level 1: the prayer, plus one quiet line at the end (once a week)', async () => {
    const user = userEvent.setup();
    const body = okBody({ safety_level: 1 });
    renderAt('/', fakeSupabase({ signedIn: true, profile: ONBOARDED, invokeResult: body }).client);
    await user.click(await screen.findByRole('button', { name: 'Pray with me' }));
    expect(await screen.findByRole('link', { name: 'Help is one tap away.' })).toHaveAttribute('href', '/support');
    expect(screen.getByText(/you don’t have to carry it alone/)).toBeInTheDocument();
  });

  it('Level 0: no quiet line', async () => {
    const user = userEvent.setup();
    renderAt('/', fakeSupabase({ signedIn: true, profile: ONBOARDED, invokeResult: okBody() }).client);
    await user.click(await screen.findByRole('button', { name: 'Pray with me' }));
    expect(await screen.findByText('Lord, thank you for rest tonight. Amen.')).toBeInTheDocument();
    expect(screen.queryByText(/Help is one tap away/)).toBeNull();
  });

  it('marks AI-written prayers “Written with AI, grounded in Scripture.”', async () => {
    const user = userEvent.setup();
    renderAt('/', fakeSupabase({ signedIn: true, profile: ONBOARDED, invokeResult: okBody() }).client);
    await user.click(await screen.findByRole('button', { name: 'Pray with me' }));
    expect(await screen.findByText('Written with AI, grounded in Scripture.')).toBeInTheDocument();
  });

  it('shows a prepared prayer and a calm Try again if the server can’t be reached (not saveable, no error code)', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderAt('/', fakeSupabase({ signedIn: true, profile: ONBOARDED, invokeResult: new Error('offline') }).client);
    await user.click(await screen.findByRole('button', { name: 'Pray with me' }));
    await vi.advanceTimersByTimeAsync(60_000); // the re-checks for a saved prayer
    const text = await screen.findByText((_, el) => el?.classList.contains('prayer-card__text') ?? false);
    expect(fallbacks.map((f) => f.prayer)).toContain(text.querySelector('.visually-hidden')?.textContent ?? text.textContent);
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    expect(screen.getByText(/couldn’t be written just now/)).not.toHaveTextContent(/Error|Details|offline/);
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    vi.useRealTimers();
  });

  it('finds today’s prayer if the service was slow but saved it anyway', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const fake = fakeSupabase({ signedIn: true, profile: ONBOARDED, invokeResult: new Error('timeout') });
    renderAt('/', fake.client);
    await user.click(await screen.findByRole('button', { name: 'Pray with me' }));
    fake.prayers.push(row()); // the server finished in the background
    await vi.advanceTimersByTimeAsync(20_000);
    expect(await screen.findByText('Lord, thank you for rest tonight. Amen.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
    vi.useRealTimers();
  });

  it('saves a prayer and rates it, with an optional note', async () => {
    const user = userEvent.setup();
    const fake = fakeSupabase({ signedIn: true, profile: ONBOARDED, prayers: [row()] });
    renderAt('/', fake.client);
    await user.click(await screen.findByRole('button', { name: 'Save' }));
    expect(fake.prayerUpdate).toHaveBeenCalledWith({ saved: true });
    expect(screen.getByRole('button', { name: 'Saved' })).toHaveAttribute('aria-pressed', 'true');

    await user.click(screen.getByRole('button', { name: 'Not quite' }));
    expect(fake.prayerUpdate).toHaveBeenCalledWith({ rating: -1 });
    await user.type(screen.getByLabelText('Anything you’d like to tell us? (optional)'), 'Too long for me');
    await user.click(screen.getByRole('button', { name: 'Send note' }));
    expect(fake.prayerUpdate).toHaveBeenCalledWith({ rating_note: 'Too long for me' });
  });

  it('marks celebration days', async () => {
    renderAt('/', fakeSupabase({ signedIn: true, profile: ONBOARDED, prayers: [row({ celebration: true, categories: ['win'] })] }).client);
    expect(await screen.findByText('A day to give thanks')).toBeInTheDocument();
  });

  it('lists saved prayers', async () => {
    const fake = fakeSupabase({ signedIn: true, profile: ONBOARDED, prayers: [row({ saved: true }), row({ id: 'p2', prayer_date: '2026-11-01', saved: false })] });
    renderAt('/prayers', fake.client);
    const main = screen.getByRole('main');
    expect(await within(main).findAllByText('Lord, thank you for rest tonight. Amen.')).toHaveLength(1);
  });

  it('marks a daily prayer answered, and lists it with answered journal entries', async () => {
    const user = userEvent.setup();
    const fake = fakeSupabase({ signedIn: true, profile: ONBOARDED, prayers: [row()], subscription: { status: 'active', plan: 'yearly' } });
    renderAt('/', fake.client);
    await user.click(await screen.findByRole('button', { name: 'Answered' }));
    await user.type(screen.getByLabelText('How was this prayer answered? (optional)'), 'Got the job!');
    await user.click(screen.getByRole('button', { name: 'Mark as answered' }));
    expect(fake.prayerUpdate).toHaveBeenCalledWith({ answered_at: expect.any(String), answered_note: 'Got the job!' });
    expect(await screen.findByText('Got the job!')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Answered' })).toBeNull();

    await user.click(screen.getByRole('link', { name: 'Journal' }));
    await user.click(await screen.findByRole('link', { name: 'Answered prayers' }));
    expect(await screen.findByText('Got the job!')).toBeInTheDocument();
    expect(screen.getByText(/From your prayer of/)).toBeInTheDocument();
  });
});

describe('after the daily prayer (Barbara, 2026-12-13)', () => {
  const MEMBER = { status: 'active', plan: 'yearly', current_period_end: '2027-12-01T00:00:00Z', cancel_at_period_end: false };

  it('heads it "A prayer for today, written for you." and closes with her own words', async () => {
    renderAt('/', fakeSupabase({ signedIn: true, profile: ONBOARDED, prayers: [row()] }).client);
    expect(await screen.findByRole('heading', { name: 'A prayer for today, written for you.' })).toBeInTheDocument();
    expect(screen.getByText('Now tell Him the rest, in your own words.')).toBeInTheDocument();
  });

  it('without a membership: the closing line only, no field', async () => {
    renderAt('/', fakeSupabase({ signedIn: true, profile: ONBOARDED, prayers: [row()] }).client);
    await screen.findByText('Now tell Him the rest, in your own words.');
    expect(screen.queryByLabelText('Add a line of your own (optional)')).toBeNull();
  });

  it('without health consent: no field, even for a member', async () => {
    renderAt('/', fakeSupabase({ subscription: MEMBER, signedIn: true, profile: { ...ONBOARDED, health_consent_at: null }, prayers: [row()] }).client);
    await screen.findByText('Now tell Him the rest, in your own words.');
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByLabelText('Add a line of your own (optional)')).toBeNull();
  });

  it('a member’s line is saved to her journal with today’s prayer, then safety-checked', async () => {
    const user = userEvent.setup();
    const fake = fakeSupabase({ subscription: MEMBER, signedIn: true, profile: ONBOARDED, prayers: [row()] });
    renderAt('/', fake.client);
    const field = await screen.findByLabelText('Add a line of your own (optional)');
    expect(screen.queryByRole('button', { name: 'Save to my journal' })).toBeNull();
    await user.type(field, 'Thank you for my girls.');
    await user.click(screen.getByRole('button', { name: 'Save to my journal' }));
    expect(await screen.findByText(/Saved to your journal\./)).toBeInTheDocument();
    expect(fake.journal).toHaveLength(1);
    expect(fake.journal[0]).toMatchObject({
      body: 'Thank you for my girls.',
      prompt: 'Now tell Him the rest, in your own words.',
      entry_date: localDate(),
      verse_ref: 'Psalm 4:8',
      categories: ['exhaustion'],
      locked: false,
      mode: 'free',
    });
    await waitFor(() => expect(fake.invoke).toHaveBeenCalledWith('safety-check', expect.anything()));
  });

  it('Level 2 in her line shows the support screen', async () => {
    const user = userEvent.setup();
    const fake = fakeSupabase({ subscription: MEMBER, signedIn: true, profile: ONBOARDED, prayers: [row()], safetyResult: 2 });
    renderAt('/', fake.client);
    await user.type(await screen.findByLabelText('Add a line of your own (optional)'), 'I want to die');
    await user.click(screen.getByRole('button', { name: 'Save to my journal' }));
    expect(await screen.findByRole('link', { name: 'Call 911' })).toBeInTheDocument();
  });
});
