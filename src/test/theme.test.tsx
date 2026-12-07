// Night theme (Barbara, 2026-12-07).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderAt } from './renderApp';
import { fakeSupabase } from './fakeSupabase';
import { FADE_MS, readThemePref, refreshTheme, resolveTheme, THEME_KEY } from '../lib/theme';

const ONBOARDED = { first_name: 'Ruth', onboarded_at: '2026-12-01T00:00:00Z', heart_categories: ['exhaustion'] };
const at = (h: number, m = 0) => new Date(2026, 11, 7, h, m);
const root = document.documentElement;

afterEach(() => {
  vi.useRealTimers();
  delete root.dataset.theme;
  root.classList.remove('theme-fade');
});

describe('when the night theme is on', () => {
  it('Automatic: night from 8 PM to 5 AM, or whenever the phone is in dark mode', () => {
    expect(resolveTheme('auto', at(19, 59), false)).toBe('light');
    expect(resolveTheme('auto', at(20, 0), false)).toBe('dark');
    expect(resolveTheme('auto', at(23, 30), false)).toBe('dark');
    expect(resolveTheme('auto', at(4, 59), false)).toBe('dark');
    expect(resolveTheme('auto', at(5, 0), false)).toBe('light');
    expect(resolveTheme('auto', at(12, 0), true)).toBe('dark');
  });

  it('Always light and Always dark ignore the clock and the phone', () => {
    expect(resolveTheme('light', at(23), true)).toBe('light');
    expect(resolveTheme('dark', at(12), false)).toBe('dark');
  });

  it('is Automatic unless she chose otherwise', () => {
    expect(readThemePref()).toBe('auto');
    localStorage.setItem(THEME_KEY, 'dark');
    expect(readThemePref()).toBe('dark');
  });

  it('the app opens in the right theme before anything is drawn, with the same rule', () => {
    const html = readFileSync(join(import.meta.dirname, '..', '..', 'index.html'), 'utf8');
    const script = html.slice(html.indexOf('THEME:START'), html.indexOf('THEME:END'));
    expect(script).toContain("localStorage.getItem('scepter.theme')");
    expect(script).toContain('h >= 20 || h < 5 || phoneDark');
    expect(html.indexOf('THEME:END')).toBeLessThan(html.indexOf('<link rel="icon"'));
  });
});

describe('never flips mid-use', () => {
  it('stays put on the same screen; changes on her next screen, with a slow fade', () => {
    localStorage.setItem(THEME_KEY, 'light');
    root.dataset.theme = 'light';
    renderAt('/terms');
    expect(root.dataset.theme).toBe('light');

    localStorage.setItem(THEME_KEY, 'dark'); // like 8 PM arriving while she reads
    expect(root.dataset.theme).toBe('light');

    vi.useFakeTimers();
    fireEvent.click(screen.getAllByRole('link', { name: 'Privacy Policy' })[0]);
    expect(root.dataset.theme).toBe('dark');
    expect(root.classList.contains('theme-fade')).toBe(true);
    act(() => vi.advanceTimersByTime(FADE_MS));
    expect(root.classList.contains('theme-fade')).toBe(false);
  });

  it('checks again when she comes back to the app', () => {
    root.dataset.theme = 'light';
    localStorage.setItem(THEME_KEY, 'dark');
    renderAt('/terms');
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(root.dataset.theme).toBe('dark');
  });

  it('refreshTheme does nothing when the theme is already right (no fade)', () => {
    root.dataset.theme = 'dark';
    localStorage.setItem(THEME_KEY, 'dark');
    refreshTheme();
    expect(root.classList.contains('theme-fade')).toBe(false);
  });
});

describe('Settings: Night theme', () => {
  it('offers Automatic, Always light and Always dark, and applies her choice at once', async () => {
    root.dataset.theme = 'light';
    renderAt('/settings', fakeSupabase({ signedIn: true, profile: ONBOARDED }).client);
    expect(await screen.findByRole('heading', { name: 'Night theme' })).toBeInTheDocument();
    const auto = screen.getByRole('button', { name: /^Automatic/ });
    expect(auto).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(screen.getByRole('button', { name: 'Always dark' }));
    expect(localStorage.getItem(THEME_KEY)).toBe('dark');
    expect(root.dataset.theme).toBe('dark');
    expect(screen.getByRole('button', { name: 'Always dark' })).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(screen.getByRole('button', { name: 'Always light' }));
    expect(root.dataset.theme).toBe('light');

    fireEvent.click(auto);
    expect(localStorage.getItem(THEME_KEY)).toBeNull();
  });
});
