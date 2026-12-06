import { afterEach, describe, expect, it } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderAt } from './renderApp';
import { fakeSupabase } from './fakeSupabase';
import { SAMPLE_ANSWER } from '../data/wisdomSample';
import { withVerses } from '../lib/wisdom';
import { libraryRefs, wisdomProblems } from '../../supabase/functions/_shared/wisdom.ts';
import library from '../data/verse-library.json';
import type { Library } from '../../supabase/functions/_shared/picker.ts';

const ONBOARDED = { first_name: 'Ruth', onboarded_at: '2026-12-01T00:00:00Z', heart_categories: ['fear'] };
const MEMBER = { status: 'active', plan: 'yearly' };
const QUESTION = 'My sister offered us her spare room in another town. Should we move or stay near the kids’ school?';
const ANSWER = { ...withVerses(SAMPLE_ANSWER), source: 'ai' as const };

afterEach(() => {
  localStorage.clear();
});

async function ask(text = QUESTION) {
  const user = userEvent.setup();
  await user.type(await screen.findByLabelText('Describe the decision or situation'), text);
  await user.click(screen.getByRole('button', { name: 'Ask for wisdom' }));
  return user;
}

describe('the example answer', () => {
  it('follows the same rules as real answers', () => {
    expect(wisdomProblems(SAMPLE_ANSWER, new Set(libraryRefs(library as Library)))).toEqual([]);
  });
});

describe('finding it', () => {
  it('a quiet link on Today', async () => {
    renderAt('/', fakeSupabase({ signedIn: true, profile: ONBOARDED, subscription: MEMBER }).client);
    expect(await screen.findByRole('link', { name: 'Ask for wisdom' })).toHaveAttribute('href', '/wisdom');
  });
});

describe('members', () => {
  it('get verses, things to weigh and a prayer, with the AI note; nothing is kept until she saves', async () => {
    const fake = fakeSupabase({ signedIn: true, profile: ONBOARDED, subscription: MEMBER, wisdomResult: { status: 'ok', answer: ANSWER, level: 0 } });
    renderAt('/wisdom', fake.client);
    expect(screen.queryByText('An example')).toBeNull();
    const user = await ask();
    expect(await screen.findByText(QUESTION)).toBeInTheDocument();
    expect(screen.getByText('Ecclesiastes 3:1')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Things to weigh' })).toBeInTheDocument();
    expect(screen.getByText(SAMPLE_ANSWER.weigh[0])).toBeInTheDocument();
    expect(screen.getByText(SAMPLE_ANSWER.prayer)).toBeInTheDocument();
    expect(screen.getByText('Written with AI, grounded in Scripture.')).toBeInTheDocument();
    expect(fake.invoke).toHaveBeenCalledWith('wisdom', { body: { question: QUESTION } });
    expect(fake.wisdomInsert).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByText(/Saved\./);
    expect(fake.wisdomInsert).toHaveBeenCalledWith(
      expect.objectContaining({ question: QUESTION, verse_refs: ['Ecclesiastes 3:1', 'Matthew 11:28-30'], weigh: SAMPLE_ANSWER.weigh, prayer: SAMPLE_ANSWER.prayer, help_note: null }),
    );
  });

  it('a heavy (Level 1) question gets the answer plus one quiet line', async () => {
    renderAt('/wisdom', fakeSupabase({ signedIn: true, profile: ONBOARDED, subscription: MEMBER, wisdomResult: { status: 'ok', answer: ANSWER, level: 1 } }).client);
    await ask();
    expect(await screen.findByRole('link', { name: 'Help is one tap away.' })).toHaveAttribute('href', '/support');
  });

  it('after three answers today: a kind “tomorrow”', async () => {
    renderAt('/wisdom', fakeSupabase({ signedIn: true, profile: ONBOARDED, subscription: MEMBER, wisdomResult: { status: 'limit', level: 0 } }).client);
    await ask();
    expect(await screen.findByText('That’s three for today. Take this to God in prayer tonight. You can ask again tomorrow.')).toBeInTheDocument();
  });

  it('if Scepter can’t be reached, her words stay in the box', async () => {
    renderAt('/wisdom', fakeSupabase({ signedIn: true, profile: ONBOARDED, subscription: MEMBER }).client);
    await ask();
    expect(await screen.findByRole('alert')).toHaveTextContent('Your words are still here.');
    expect(screen.getByLabelText('Describe the decision or situation')).toHaveValue(QUESTION);
  });
});

describe('non-members: show, don’t just invite (Barbara, 2026-12-06)', () => {
  it('see a clearly labelled example answer', async () => {
    renderAt('/wisdom', fakeSupabase({ signedIn: true, profile: ONBOARDED }).client);
    expect(await screen.findByText('An example')).toBeInTheDocument();
    expect(screen.getByText('This is a made-up question, to show what an answer looks like.')).toBeInTheDocument();
    expect(screen.getByText(SAMPLE_ANSWER.weigh[0])).toBeInTheDocument();
    // The example was not written by AI for her: no AI note on it.
    expect(screen.queryByText('Written with AI, grounded in Scripture.')).toBeNull();
  });

  it('asking shows the membership invitation, and her words are not kept', async () => {
    renderAt('/wisdom', fakeSupabase({ signedIn: true, profile: ONBOARDED, wisdomResult: { status: 'paywall', level: 0 } }).client);
    await ask();
    expect(await screen.findByText('Wisdom answers are part of membership. Your words weren’t kept.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'See membership' })).toHaveAttribute('href', '/membership');
    expect(screen.queryByRole('link', { name: 'Help is one tap away.' })).toBeNull();
  });

  it('safety before the paywall: real danger shows the support screen, not membership', async () => {
    renderAt('/wisdom', fakeSupabase({ signedIn: true, profile: ONBOARDED, wisdomResult: { status: 'crisis' } }).client);
    await ask('I don’t want to be here anymore and I’ve been saving pills.');
    expect(await screen.findByRole('heading', { name: 'You don’t have to carry this alone.' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'See membership' })).toBeNull();
  });

  it('a heavy (Level 1) question still gets the quiet line with the invitation', async () => {
    renderAt('/wisdom', fakeSupabase({ signedIn: true, profile: ONBOARDED, wisdomResult: { status: 'paywall', level: 1 } }).client);
    await ask();
    expect(await screen.findByRole('link', { name: 'Help is one tap away.' })).toBeInTheDocument();
  });

  it('even offline, clear danger words show the support screen', async () => {
    renderAt('/wisdom', fakeSupabase({ signedIn: true, profile: ONBOARDED }).client);
    await ask('I want to die. I have a plan for tonight.');
    expect(await screen.findByRole('heading', { name: 'You don’t have to carry this alone.' })).toBeInTheDocument();
  });
});

describe('consent', () => {
  it('without the health data agreement there is no box to type in', async () => {
    renderAt('/wisdom', fakeSupabase({ signedIn: true, profile: { ...ONBOARDED, health_consent_at: null }, subscription: MEMBER }).client);
    expect(await screen.findByText('Before you type your own words, please read how we care for them.')).toBeInTheDocument();
    expect(screen.queryByLabelText('Describe the decision or situation')).toBeNull();
  });
});

describe('saved wisdom', () => {
  const saved = {
    id: 'ws1',
    question: QUESTION,
    verse_refs: SAMPLE_ANSWER.verse_refs,
    weigh: SAMPLE_ANSWER.weigh,
    prayer: SAMPLE_ANSWER.prayer,
    help_note: null,
    created_at: '2026-12-06T15:00:00Z',
  };

  it('lists what she saved, with the verses from the WEB file, and she can delete it', async () => {
    const user = userEvent.setup();
    const fake = fakeSupabase({ signedIn: true, profile: ONBOARDED, subscription: MEMBER, wisdomSaved: [saved] });
    renderAt('/wisdom/saved', fake.client);
    expect(await screen.findByText(QUESTION)).toBeInTheDocument();
    expect(screen.getByText('Matthew 11:28-30')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await user.click(screen.getByRole('button', { name: 'Delete it' }));
    await waitFor(() => expect(screen.queryByText(QUESTION)).toBeNull());
    expect(fake.wisdomDelete).toHaveBeenCalled();
    expect(screen.getByText('Wisdom you save will be kept here, just for you.')).toBeInTheDocument();
  });
});
