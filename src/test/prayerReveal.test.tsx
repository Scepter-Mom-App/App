// The daily prayer's wait and reveal (Barbara, 2026-12-07; approved demo PrayerRevealC).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderAt } from './renderApp';
import { fakeSupabase } from './fakeSupabase';
import { REVEAL, afterDelay, lineDelay, prayerLines } from '../lib/prayerReveal';

const ONBOARDED = { first_name: 'Ruth', onboarded_at: '2026-12-01T00:00:00Z', heart_categories: ['exhaustion'], health_consent_at: '2026-12-01T00:00:00Z' };
const OK = {
  status: 'ok',
  prayer: {
    id: 'p1', prayer_date: '2026-12-07', categories: ['exhaustion'], verse_category: 'exhaustion', verse_ref: 'Psalm 4:8',
    verse_text: 'In peace I will both lay myself down and sleep, for you alone, LORD, make me live in safety.',
    prayer: 'Lord, thank you for rest tonight. Amen.', step: 'Drink a glass of water.', source: 'ai', celebration: false,
    saved: false, rating: null, rating_note: null,
  },
};
const css = readFileSync(join(import.meta.dirname, '..', 'styles', 'pages.css'), 'utf8');
const tokens = readFileSync(join(import.meta.dirname, '..', 'styles', 'tokens.css'), 'utf8');

afterEach(() => {
  REVEAL.minWaitMs = 0;
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('prayer lines', () => {
  it('splits by sentence, never mid-sentence, and keeps every word', () => {
    const text = 'Lord, this morning I come to You tired, but not alone. You know the list in front of me. Amen.';
    const lines = prayerLines(text);
    expect(lines).toEqual(['Lord, this morning I come to You tired, but not alone.', 'You know the list in front of me.', 'Amen.']);
    expect(lines.join(' ')).toBe(text);
  });

  it('splits a long sentence once more at a comma near its middle', () => {
    const text =
      'Give me peace that doesn’t depend on how today goes, patience for the small moments, and eyes to see Your hand in the ordinary.';
    const lines = prayerLines(text);
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.every((l) => l.length <= 90)).toBe(true);
    expect(lines.join(' ')).toBe(text);
    expect(lines.slice(0, -1).every((l) => /[,;:—]$/.test(l))).toBe(true);
  });

  it('times the lines like the demo: 0.42 s apart, the verse and buttons as the last settles', () => {
    expect(lineDelay(0)).toBeCloseTo(0.15);
    expect(lineDelay(6)).toBeCloseTo(2.67);
    expect(afterDelay(7)).toBeCloseTo(3.32);
  });

  it('ink: 7px blur, 10px lower, clear, over 1.2 s; the orb breathes on 3 s and opens over 1.8 s', () => {
    expect(css).toMatch(/\.ink-line \{\s*animation: ink-settle var\(--dur-slow\)/);
    expect(tokens).toContain('--dur-slow: 1.2s;');
    expect(tokens).toContain('--dur-breath: 3s;');
    expect(tokens).toContain('--dur-release: 1.8s;');
    expect(css).toMatch(/@keyframes ink-settle \{\s*from \{\s*opacity: 0;\s*filter: blur\(7px\);\s*transform: translateY\(10px\);/);
    expect(css).toContain('animation: orb-breathe var(--dur-breath) var(--ease-soft) infinite');
    expect(css).toContain('animation: orb-release var(--dur-release) var(--ease) both');
  });

  it('Reduce Motion: a still orb, the prayer fades in as one block', () => {
    const rm = css.slice(css.lastIndexOf('@media (prefers-reduced-motion: reduce)'));
    expect(rm).toMatch(/\.prayer-orb--breathe \{\s*animation: none !important/);
    expect(rm).toMatch(/\.ink-line \{\s*animation: none !important/);
    expect(rm).toMatch(/\.prayer-lines \{\s*animation: rm-fade-in/);
  });
});

describe('after she taps Pray with me', () => {
  it('shows the orb at once and keeps it at least ~1.5 s, then the prayer line by line and the verse beneath', async () => {
    REVEAL.minWaitMs = 1500;
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ left: 105, top: 300, width: 180, height: 180 } as DOMRect);
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderAt('/', fakeSupabase({ signedIn: true, profile: ONBOARDED, invokeResult: OK }).client);
    await user.click(await screen.findByRole('button', { name: 'Pray with me' }));
    expect(screen.getByText('Writing your prayer…')).toBeInTheDocument();
    expect(screen.getByText('Take a slow breath while you wait.')).toBeInTheDocument();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(screen.getByText('Writing your prayer…')).toBeInTheDocument(); // the answer came at once, the orb stays
    await act(async () => {
      await vi.advanceTimersByTimeAsync(600);
    });
    const text = await screen.findByText('Lord, thank you for rest tonight. Amen.');
    const lines = text.closest('p')!.querySelectorAll('.ink-line');
    expect([...lines].map((l) => l.textContent)).toEqual(['Lord, thank you for rest tonight.', 'Amen.']);
    expect((lines[1] as HTMLElement).style.animationDelay).toBe('0.57s');
    // The orb opens outward from exactly where it was breathing.
    const release = document.querySelector('.prayer-orb--release') as HTMLElement;
    expect(release.style).toMatchObject({ left: '105px', top: '300px', width: '180px' });
    // The verse comes after the prayer, with the buttons, in one softly fading group.
    const after = document.querySelector('.prayer-card__after') as HTMLElement;
    expect(after.querySelector('.scripture')).not.toBeNull();
    expect(after.contains(screen.getByRole('button', { name: 'Save' }))).toBe(true);
    expect(text.closest('p')!.compareDocumentPosition(after) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('after about 10 seconds, gently thanks her for her patience', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const fake = fakeSupabase({ signedIn: true, profile: ONBOARDED });
    fake.client.functions.invoke = (() => new Promise(() => {})) as never; // still writing
    renderAt('/', fake.client);
    await user.click(await screen.findByRole('button', { name: 'Pray with me' }));
    expect(screen.getByText('Take a slow breath while you wait.')).toBeInTheDocument();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000);
    });
    expect(screen.getByText('Still writing… thank you for your patience.')).toBeInTheDocument();
  });

  it('adds no screen or step: the running head and the 988 line stay while she waits', async () => {
    const user = userEvent.setup();
    const fake = fakeSupabase({ signedIn: true, profile: ONBOARDED });
    fake.client.functions.invoke = (() => new Promise(() => {})) as never;
    renderAt('/', fake.client);
    await user.click(await screen.findByRole('button', { name: 'Pray with me' }));
    expect(screen.getByText('Writing your prayer…')).toBeInTheDocument();
    expect(screen.getAllByText(/988/).length).toBeGreaterThan(0);
  });
});
