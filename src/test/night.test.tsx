import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen } from '@testing-library/react';
import { renderAt } from './renderApp';
import { fakeSupabase } from './fakeSupabase';
import { NIGHT_ENDING, NIGHT_PRAYERS, isNightHours, nightIndex } from '../data/nightPrayers';
import { nightPlan, nightScript, pickVoice, spokenRef } from '../lib/night';
import library from '../data/verse-library.json';
import versesFile from '../data/verses.json';
import { lookup } from '../../supabase/functions/_shared/scripture.ts';
import { BANNED } from '../../supabase/functions/_shared/validate.ts';

const ONBOARDED = { first_name: 'Ruth', onboarded_at: '2026-12-01T00:00:00Z', heart_categories: ['rest'] };
const REST = (library as { categories: Record<string, { refs: string[] }> }).categories.rest.refs;

afterEach(() => {
  vi.useRealTimers();
  localStorage.clear();
});

describe('the night prayers', () => {
  it('there are 30, in her voice, gentle, with no Scripture quoted and no “should”', () => {
    expect(NIGHT_PRAYERS.length).toBe(30);
    expect(new Set(NIGHT_PRAYERS.map(([a]) => a)).size).toBe(30);
    for (const [a, b] of NIGHT_PRAYERS) {
      expect(a).toMatch(/^(Lord|Father), /);
      const text = `${a} ${b}`;
      expect(text).not.toMatch(/\bshould\b|\bmust\b|\d+:\d+/i);
      for (const re of BANNED) expect(text).not.toMatch(re);
      expect(text.split(/\s+/).length).toBeLessThanOrEqual(55);
      expect(b).not.toMatch(/\brest\W*$/i); // the closing line says it (Barbara, 2026-12-09)
    }
  });

  it('has exactly three breaths, and the circle follows the voice', () => {
    const script = nightScript(nightPlan(new Date(2026, 11, 6, 22)), NIGHT_ENDING);
    expect(script.filter((l) => l.breath === 'in')).toHaveLength(3);
    expect(script.filter((l) => l.breath === 'out')).toHaveLength(3);
    expect(script.filter((l) => /breathe in/i.test(l.text))).toHaveLength(3);
  });

  it('always end with the same words', () => {
    expect(NIGHT_ENDING).toBe('I can rest now. God is in charge.');
    const script = nightScript(nightPlan(new Date(2026, 11, 6, 22)), NIGHT_ENDING);
    expect(script.at(-1)).toMatchObject({ stage: 4, text: 'I can rest now. God is in charge.' });
  });

  it('every prayer is used once before any repeats; 2 AM counts as the night before', () => {
    const seen = new Set<number>();
    for (let d = 0; d < NIGHT_PRAYERS.length; d++) seen.add(nightIndex(new Date(2026, 11, 1 + d, 21), NIGHT_PRAYERS.length));
    expect(seen.size).toBe(NIGHT_PRAYERS.length);
    expect(nightIndex(new Date(2026, 11, 7, 2), 30)).toBe(nightIndex(new Date(2026, 11, 6, 22), 30));
    expect(nightIndex(new Date(2026, 11, 7, 6), 30)).not.toBe(nightIndex(new Date(2026, 11, 6, 22), 30));
  });

  it('the verse is a rest verse from the World English Bible file, word for word', () => {
    const verses = versesFile.verses as Record<string, string>;
    for (const ref of REST) expect(lookup(ref, verses).length).toBeGreaterThan(20);
    const plan = nightPlan(new Date(2026, 11, 6, 22));
    expect(REST).toContain(plan.verse!.ref);
    expect(plan.verse!.text).toBe(lookup(plan.verse!.ref, verses));
  });

  it('reads references and the divine name naturally', () => {
    expect(spokenRef('Psalm 4:8')).toBe('Psalm 4, verse 8.');
    expect(spokenRef('Numbers 6:24-26')).toBe('Numbers 6, verses 24 to 26.');
    const plan = { verse: { ref: 'Psalm 4:8', text: 'for you alone, LORD, make me live in safety.' }, prayer: NIGHT_PRAYERS[0] };
    expect(nightScript(plan, NIGHT_ENDING).find((l) => l.stage === 2)?.text).toBe('Psalm 4, verse 8. for you alone, Lord, make me live in safety.');
  });

  it('8 PM to 5 AM is night', () => {
    expect(isNightHours(new Date(2026, 11, 6, 19, 59))).toBe(false);
    expect(isNightHours(new Date(2026, 11, 6, 20, 0))).toBe(true);
    expect(isNightHours(new Date(2026, 11, 7, 2, 0))).toBe(true);
    expect(isNightHours(new Date(2026, 11, 7, 5, 0))).toBe(false);
  });
});

describe('choosing the voice', () => {
  const v = (name: string, lang = 'en-US', localService = true) => ({ name, lang, localService }) as SpeechSynthesisVoice;
  const voices = [v('Thomas', 'fr-FR'), v('Samantha'), v('Daniel', 'en-GB'), v('Ava (Premium)'), v('Fred')];

  it('picks a woman’s or a man’s English voice on the phone, skipping premium voices that may not be downloaded', () => {
    expect(pickVoice(voices, 'her')?.name).toBe('Samantha');
    expect(pickVoice(voices, 'him')?.name).toBe('Daniel');
    // Robotic novelty voices are never used.
    expect(pickVoice([v('Fred'), v('Zarvox'), v('Aaron')], 'him')?.name).toBe('Aaron');
    expect(pickVoice([v('Google UK English Female', 'en-GB'), v('Google UK English Male', 'en-GB')], 'him')?.name).toBe('Google UK English Male');
  });

  it('falls back to any English voice, or none', () => {
    expect(pickVoice([v('Moira', 'en-IE')], 'him')?.name).toBe('Moira');
    expect(pickVoice([v('Thomas', 'fr-FR')], 'her')).toBeNull();
  });
});

describe('Today', () => {
  it('from 8 PM, night prayer is the main button at the top', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 6, 22, 15));
    renderAt('/', fakeSupabase({ signedIn: true, profile: ONBOARDED }).client);
    const main = await screen.findByRole('link', { name: /Night prayer.*Lay it down/ });
    expect(main).toHaveAttribute('href', '/night');
    expect(screen.getAllByRole('link', { name: /Night prayer/ })).toHaveLength(1);
  });

  it('in the day, it is a quiet link', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 6, 10, 15));
    renderAt('/', fakeSupabase({ signedIn: true, profile: ONBOARDED }).client);
    expect(await screen.findByRole('link', { name: 'Night prayer' })).toHaveAttribute('href', '/night');
    expect(screen.queryByText('Lay it down. It will be read aloud.')).toBeNull();
  });
});

describe('the night prayer screen', () => {
  it('asks for a voice the first time, then remembers it on this phone', async () => {
    renderAt('/night', fakeSupabase({ signedIn: true, profile: ONBOARDED }).client);
    fireEvent.click(await screen.findByRole('button', { name: 'Her voice' }));
    expect(localStorage.getItem('scepter.nightVoice')).toBe('her');
    expect(screen.getByRole('heading', { name: /Lay it down/ })).toBeInTheDocument();
    expect(screen.getByText('It will be read aloud. Set the phone down and close your eyes.')).toBeInTheDocument();
  });

  it('is free for every signed-in mom, member or not, and keeps the 988 line', async () => {
    localStorage.setItem('scepter.nightVoice', 'him');
    renderAt('/night', fakeSupabase({ signedIn: true, profile: ONBOARDED }).client);
    expect(await screen.findByRole('button', { name: 'Begin' })).toBeInTheDocument();
    expect(screen.queryByText(/membership/i)).toBeNull();
    expect(screen.getAllByTestId('crisis-line').length).toBeGreaterThan(0);
  });

  it('breathe → verse → prayer → “I can rest now. God is in charge.”, by tapping', async () => {
    localStorage.setItem('scepter.nightVoice', 'her');
    const plan = nightPlan();
    renderAt('/night', fakeSupabase({ signedIn: true, profile: ONBOARDED }).client);
    fireEvent.click(await screen.findByRole('button', { name: 'Begin' }));
    expect(screen.getByText('Three slow breaths.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /tap anywhere to move on/i }));
    expect(screen.getByText(`${plan.verse!.ref} · World English Bible`)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /tap anywhere to move on/i }));
    expect(screen.getByText(plan.prayer[0])).toBeInTheDocument();
    expect(screen.getByText(plan.prayer[1])).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /tap anywhere to move on/i }));
    expect(screen.getByText('I can rest now.')).toBeInTheDocument();
    expect(screen.getByText('God is in charge.')).toBeInTheDocument();
    // At the end a stray tap changes nothing.
    fireEvent.click(screen.getByText('I can rest now.'));
    expect(screen.getByText('God is in charge.')).toBeInTheDocument();
  });

  it('plays through on its own, even on a phone without a voice', async () => {
    localStorage.setItem('scepter.nightVoice', 'her');
    renderAt('/night', fakeSupabase({ signedIn: true, profile: ONBOARDED }).client);
    const begin = await screen.findByRole('button', { name: 'Begin' });
    vi.useFakeTimers();
    fireEvent.click(begin);
    for (let i = 0; i < 40 && !screen.queryByText('I can rest now.'); i++) {
      await act(async () => {
        vi.advanceTimersByTime(5000);
      });
    }
    expect(screen.getByText('I can rest now.')).toBeInTheDocument();
  });

  it('if the device can’t read aloud, it says so quietly and the words stay on screen', async () => {
    localStorage.setItem('scepter.nightVoice', 'her');
    renderAt('/night', fakeSupabase({ signedIn: true, profile: ONBOARDED }).client);
    fireEvent.click(await screen.findByRole('button', { name: 'Begin' }));
    expect(screen.getByRole('status')).toHaveTextContent('This device isn’t reading aloud right now, so the words stay on screen.');
    expect(screen.getByText('Three slow breaths.')).toBeInTheDocument();
  });

  it('needs her to be signed in', () => {
    renderAt('/night', fakeSupabase({ signedIn: false }).client);
    expect(screen.queryByRole('button', { name: 'Begin' })).toBeNull();
  });
});

describe('Settings', () => {
  it('she can change the night prayer voice', async () => {
    localStorage.setItem('scepter.nightVoice', 'her');
    renderAt('/settings', fakeSupabase({ signedIn: true, profile: ONBOARDED }).client);
    const him = await screen.findByRole('button', { name: 'His voice' });
    expect(screen.getByRole('button', { name: 'Her voice' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(him);
    expect(him).toHaveAttribute('aria-pressed', 'true');
    expect(localStorage.getItem('scepter.nightVoice')).toBe('him');
  });
});
