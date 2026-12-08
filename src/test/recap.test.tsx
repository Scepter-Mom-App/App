// "Your week with God" (Barbara, 2026-12-02 and 2026-12-06): the look-back screen, the Sunday card and Look-backs.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderAt } from './renderApp';
import { fakeSupabase, type JournalRowFake, type PrayerRowFake } from './fakeSupabase';

const ONBOARDED = { first_name: 'Ruth', onboarded_at: '2026-12-01T00:00:00Z', heart_categories: ['exhaustion'] };
const MEMBER = { status: 'active', plan: 'yearly' };
const WEEK = '2026-11-30';

const RECAP = {
  week_start: WEEK,
  word: 'Rest',
  blessing: 'You brought your days to God. He was with you in every one.',
  themes_title: 'Exhaustion and money worries.',
  themes_body: 'You brought these to God this week, instead of holding them alone.',
  win_title: null,
  win_body: null,
  verse_ref: 'Isaiah 40:31',
  verse_category: 'exhaustion',
  source: 'ai',
  seen_pages: [],
};

const prayer = (over: Partial<PrayerRowFake> = {}): PrayerRowFake => ({
  id: 'p1',
  prayer_date: '2026-12-02',
  categories: ['exhaustion'],
  verse_category: 'exhaustion',
  verse_ref: 'Psalm 4:8',
  prayer: 'Lord, give me patience for the small moments. Amen.',
  step: 'Breathe.',
  source: 'ai',
  celebration: false,
  saved: true,
  rating: null,
  rating_note: null,
  ...over,
});
const entry = (over: Partial<JournalRowFake> = {}): JournalRowFake => ({
  id: 'j1',
  entry_date: '2026-12-01',
  prompt: null,
  verse_ref: 'Psalm 46:1',
  body: 'Tired today.',
  locked: false,
  highlights: [],
  answered_at: null,
  answered_note: null,
  ...over,
});

const full = () =>
  fakeSupabase({
    signedIn: true,
    profile: ONBOARDED,
    subscription: MEMBER,
    recaps: [RECAP],
    prayers: [prayer(), prayer({ id: 'p2', prayer_date: '2026-12-03', saved: false, answered_at: '2026-12-04T15:00:00Z', answered_note: 'A steady job.' })],
    journal: [entry(), entry({ id: 'j2', locked: true, body: 'LOCKED secret' })],
    requests: [
      { id: 'r1', body: 'Patience with my oldest.', entry_id: 'j1', answered_at: null, answered_note: null, created_at: '2026-12-03T12:00:00Z' },
      { id: 'r2', body: 'A secret request.', entry_id: 'j2', answered_at: null, answered_note: null, created_at: '2026-12-04T12:00:00Z' },
      { id: 'r3', body: 'A way through this month’s bills.', entry_id: null, answered_at: null, answered_note: null, created_at: '2026-12-02T12:00:00Z' },
      { id: 'r4', body: 'Rest for my body.', entry_id: null, answered_at: null, answered_note: null, created_at: '2026-12-01T12:00:00Z' },
    ],
    words: [
      { id: 'w1', word: 'steadfast', verse_ref: 'Psalm 46:1', entry_id: 'j1', created_at: '2026-12-02T12:00:00Z' },
      { id: 'w2', word: 'hidden', verse_ref: 'Psalm 46:1', entry_id: 'j2', created_at: '2026-12-03T12:00:00Z' },
      { id: 'w3', word: 'hidden', verse_ref: 'Psalm 46:1', entry_id: 'j2', created_at: '2026-12-03T13:00:00Z' },
    ],
  });

const rows = () => within(screen.getByRole('navigation', { name: 'Pages' })).getAllByRole('button');

describe('Your week with God', () => {
  it('a full week: cover, her word, the page count as a word, and the contents in order', async () => {
    renderAt(`/recap/${WEEK}`, full().client);
    expect(await screen.findByRole('heading', { level: 1, name: 'Steadfast.' })).toBeInTheDocument();
    expect(screen.getByText('Your week, in six short pages. Read them in any order.')).toBeInTheDocument();
    expect(screen.getByText('Nov 30 – Dec 6')).toBeInTheDocument();
    expect(rows().map((r) => r.textContent)).toEqual([
      '01Your week in a word',
      '02What you carried',
      '03Your prayers',
      '04What God did',
      '05A verse for the week',
      '06Write back',
    ]);
  });

  it('opens pages in any order, moves with the arrows, and marks pages read', async () => {
    const fake = full();
    renderAt(`/recap/${WEEK}`, fake.client);
    await screen.findByText('Nov 30 – Dec 6');
    await userEvent.click(screen.getByRole('button', { name: 'What you carried' }));
    const page = screen.getByRole('dialog');
    expect(within(page).getByRole('heading', { name: 'Exhaustion and money worries.' })).toHaveFocus();
    expect(within(page).getByText('He hasn’t forgotten these.')).toBeInTheDocument();
    // Her two most recent open requests; never one from a locked entry.
    expect(within(page).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Patience with my oldest.', 'A way through this month’s bills.']);
    expect(within(page).getByText('Page 02 of 06')).toBeInTheDocument();
    // The line goes out one equal step per page.
    expect(page.querySelector('.rc-pbar')).toHaveStyle({ transform: `scaleX(${2 / 6})` });
    expect(within(page).getByText('Written with AI, grounded in Scripture.')).toBeInTheDocument();

    await userEvent.click(within(page).getByRole('button', { name: 'Next page' }));
    expect(screen.getByRole('heading', { name: 'Every prayer, heard.' })).toBeInTheDocument();
    expect(document.querySelector('.rc-pbar')).toHaveStyle({ transform: 'scaleX(0.5)' });
    expect(screen.getByText('One you saved: “Lord, give me patience for the small moments.”')).toBeInTheDocument();
    expect(screen.queryByText('Written with AI, grounded in Scripture.')).toBeNull();

    await userEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(screen.getByRole('heading', { name: 'He answered.' })).toBeInTheDocument();
    expect(screen.getByText('A steady job.')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Contents' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('button', { name: 'What you carried, read' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'What God did, read' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Your week in a word' })).toBeInTheDocument();
    expect(fake.recapUpdate).toHaveBeenLastCalledWith({ seen_pages: ['carried', 'prayers', 'answered'] });
  });

  it('the verse page: World English Bible text with its reference beneath, LORD in small capitals', async () => {
    renderAt(`/recap/${WEEK}`, full().client);
    await userEvent.click(await screen.findByRole('button', { name: 'A verse for the week' }));
    const title = screen.getByRole('heading', { level: 1 });
    expect(title).toHaveTextContent(/^but those who wait for the Lord will renew their strength/);
    expect(title.querySelector('.sc')).toHaveTextContent('Lord');
    expect(screen.getByText('Isaiah 40:31 · World English Bible')).toBeInTheDocument();
  });

  it('the Scepter. wordmark on the cover goes home', async () => {
    renderAt(`/recap/${WEEK}`, full().client);
    await screen.findByRole('heading', { level: 1, name: 'Steadfast.' });
    const cover = screen.getByRole('region', { name: 'Your week with God' });
    const home = within(cover).getByRole('link', { name: 'Scepter, home' });
    expect(home).toHaveAttribute('href', '/');
    await userEvent.click(home);
    expect(screen.queryByRole('heading', { level: 1, name: 'Steadfast.' })).not.toBeInTheDocument();
  });

  it('Write back opens a free write with the question', async () => {
    renderAt(`/recap/${WEEK}`, full().client);
    await userEvent.click(await screen.findByRole('button', { name: 'Write back' }));
    expect(screen.getByText('A sentence is enough. You can come back to it anytime.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Start writing' }));
    expect(await screen.findByLabelText('What will you carry into this week?')).toBeInTheDocument();
  });

  it('a quiet week: empty pages are left out; no counts anywhere', async () => {
    renderAt(`/recap/${WEEK}`, fakeSupabase({ signedIn: true, profile: ONBOARDED, subscription: MEMBER, recaps: [RECAP] }).client);
    expect(await screen.findByRole('heading', { level: 1, name: 'Rest.' })).toBeInTheDocument();
    expect(screen.getByText('Your week, in four short pages. Read them in any order.')).toBeInTheDocument();
    expect(rows().map((r) => r.textContent)).toEqual(['01Your week in a word', '02What you carried', '03A verse for the week', '04Write back']);
    await userEvent.click(screen.getByRole('button', { name: 'What you carried' }));
    expect(screen.queryByText('He hasn’t forgotten these.')).toBeNull();
    expect(document.body.textContent).not.toMatch(/came boldly|times this week|streak|missed/i);
  });

  it('asks the server to write the week when it isn’t stored yet', async () => {
    const fake = fakeSupabase({ signedIn: true, profile: ONBOARDED, subscription: MEMBER, recapResult: { recap: { ...RECAP, word: 'Held' } } });
    renderAt(`/recap/${WEEK}`, fake.client);
    expect(await screen.findByRole('heading', { level: 1, name: 'Held.' })).toBeInTheDocument();
    expect(fake.invoke).toHaveBeenCalledWith('weekly-recap', { body: { week_start: WEEK } });
  });

  it('not a member and nothing stored: a gentle note, no pages', async () => {
    renderAt(`/recap/${WEEK}`, fakeSupabase({ signedIn: true, profile: ONBOARDED, recapResult: { recap: null, reason: 'membership' } }).client);
    expect(await screen.findByText('Your weekly look-back is part of Scepter membership.')).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Pages' })).toBeNull();
  });

  it('a quiet line to the support page only after a Level 2 that week, without alarming words', async () => {
    const calm = full();
    const { unmount } = renderAt(`/recap/${WEEK}`, calm.client);
    await screen.findByText('Nov 30 – Dec 6');
    expect(screen.queryByRole('link', { name: 'help is here' })).toBeNull();
    unmount();

    const heavy = fakeSupabase({ signedIn: true, profile: ONBOARDED, subscription: MEMBER, recaps: [RECAP], journal: [entry({ locked: true, safety_level: 2 } as Partial<JournalRowFake>)] });
    renderAt(`/recap/${WEEK}`, heavy.client);
    expect(await screen.findByRole('link', { name: 'help is here' })).toHaveAttribute('href', '/support');
    const recap = document.querySelector('.recap')!;
    const words = (recap.textContent ?? '').replace(/In crisis\? Call or text 988/g, '');
    expect(words).not.toMatch(/crisis|concerning|flagged|detected/i);
  });

  it('the 988 line is on the contents and on every page', async () => {
    renderAt(`/recap/${WEEK}`, full().client);
    await screen.findByText('Nov 30 – Dec 6');
    expect(within(document.querySelector('.rc-cover') as HTMLElement).getByText(/In crisis\?/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Your week in a word' }));
    expect(within(screen.getByRole('dialog')).getByText(/In crisis\?/)).toBeInTheDocument();
  });

  it('no preview controls in the app', async () => {
    renderAt(`/recap/${WEEK}`, full().client);
    await screen.findByText('Nov 30 – Dec 6');
    expect(screen.queryByText(/Sample/)).toBeNull();
    expect(screen.queryByText('Night prayer')).toBeNull();
  });

  it('a date that isn’t a Monday goes back to the journal', async () => {
    renderAt('/recap/2026-12-01', full().client);
    expect(await screen.findByRole('link', { name: /^Free write/ })).toBeInTheDocument();
  });
});

describe('the Sunday card and Look-backs', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('on Sunday, if she prayed that week, the card is at the top of Today and the journal', async () => {
    vi.setSystemTime(new Date(2026, 11, 6, 9, 0)); // Sunday morning
    const fake = fakeSupabase({ signedIn: true, profile: ONBOARDED, subscription: MEMBER, prayers: [prayer()] });
    const { unmount } = renderAt('/', fake.client);
    expect(await screen.findByRole('link', { name: /A look back at your week/ })).toHaveAttribute('href', `/recap/${WEEK}`);
    unmount();
    renderAt('/journal', fake.client);
    expect(await screen.findByRole('link', { name: /A look back at your week/ })).toHaveAttribute('href', `/recap/${WEEK}`);
    // It never opens by itself.
    expect(screen.queryByRole('navigation', { name: 'Pages' })).toBeNull();
  });

  it('Tuesday still; Wednesday not', async () => {
    vi.setSystemTime(new Date(2026, 11, 8, 21, 0)); // Tuesday night
    const { unmount } = renderAt('/journal', fakeSupabase({ signedIn: true, profile: ONBOARDED, subscription: MEMBER, prayers: [prayer()] }).client);
    expect(await screen.findByRole('link', { name: /A look back at your week/ })).toBeInTheDocument();
    unmount();
    vi.setSystemTime(new Date(2026, 11, 9, 9, 0)); // Wednesday
    renderAt('/journal', fakeSupabase({ signedIn: true, profile: ONBOARDED, subscription: MEMBER, prayers: [prayer()] }).client);
    await screen.findByRole('link', { name: /^Free write/ });
    expect(screen.queryByRole('link', { name: /A look back at your week/ })).toBeNull();
  });

  it('no card in a week she didn’t pray or write (a locked entry alone doesn’t count)', async () => {
    vi.setSystemTime(new Date(2026, 11, 6, 9, 0));
    renderAt('/journal', fakeSupabase({ signedIn: true, profile: ONBOARDED, subscription: MEMBER, journal: [entry({ locked: true })] }).client);
    await screen.findByRole('link', { name: /^Free write/ });
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByRole('link', { name: /A look back at your week/ })).toBeNull();
  });

  it('Look-backs: her past weeks in the journal', async () => {
    renderAt('/journal', fakeSupabase({ signedIn: true, profile: ONBOARDED, subscription: MEMBER, recaps: [RECAP] }).client);
    const section = (await screen.findByRole('heading', { name: 'Look-backs' })).closest('section')!;
    expect(within(section).getByRole('link', { name: /Nov 30 – Dec 6/ })).toHaveAttribute('href', `/recap/${WEEK}`);
  });
});

describe('the verse page size', () => {
  it('a long verse steps down so it never fills the screen; a short one keeps the full size', async () => {
    const { verseSize } = await import('../pages/recap/Recap');
    const short = 'In peace I will both lay myself down and sleep.';
    const long = Array.from({ length: 60 }, () => 'word').join(' ');
    expect(verseSize(short, { w: 1000 })).toBe('2.800rem');
    expect(parseFloat(verseSize(long, { w: 1000 }))).toBeLessThan(1.9);
    expect(verseSize(long, { w: 390 })).toMatch(/^clamp\(1\.25rem, .*vw, 1\.\d+rem\)$/);
  });
});
