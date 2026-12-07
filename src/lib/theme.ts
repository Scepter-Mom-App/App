/**
 * Night theme (Barbara, 2026-12-07).
 * - Her choice, kept on this phone: "auto" (default), "light" or "dark".
 * - Automatic = night from 8 PM to 5 AM local time, or any time the phone is in dark mode.
 * - Never flips mid-use: the theme is decided when the app opens (inline script in index.html, the same
 *   rule as resolveTheme below), and checked again only when she moves to another screen or comes back
 *   to the app. A change then fades in over about 1.5 seconds (html.theme-fade in tokens.css).
 * The night prayer screen has its own dark design and is not affected.
 */
export type ThemePref = 'auto' | 'light' | 'dark';
export type Theme = 'light' | 'dark';

export const THEME_KEY = 'scepter.theme';
export const FADE_MS = 1600;
/** The browser bar colour for each theme (the page background). */
export const THEME_COLOR: Record<Theme, string> = { light: '#F5F4F2', dark: '#07030A' };

export function readThemePref(): ThemePref {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return v === 'light' || v === 'dark' ? v : 'auto';
  } catch {
    return 'auto';
  }
}

export function isNightHour(now: Date): boolean {
  const h = now.getHours();
  return h >= 20 || h < 5;
}

function phoneIsDark(): boolean {
  try {
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  } catch {
    return false;
  }
}

export function resolveTheme(pref: ThemePref, now = new Date(), prefersDark = phoneIsDark()): Theme {
  if (pref !== 'auto') return pref;
  return isNightHour(now) || prefersDark ? 'dark' : 'light';
}

export function currentTheme(): Theme {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

let fadeTimer: ReturnType<typeof setTimeout> | undefined;

/** Puts the theme on the page; with fade, the colours change slowly instead of in one cut. */
export function applyTheme(theme: Theme, fade = true): void {
  const root = document.documentElement;
  if (currentTheme() === theme && root.dataset.theme) return;
  if (fade) {
    root.classList.add('theme-fade');
    clearTimeout(fadeTimer);
    fadeTimer = setTimeout(() => root.classList.remove('theme-fade'), FADE_MS);
  }
  root.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLOR[theme]);
}

/** Checks the time and her choice again. Call only between screens or when the app comes back. */
export function refreshTheme(now = new Date()): Theme {
  const theme = resolveTheme(readThemePref(), now);
  applyTheme(theme);
  return theme;
}

/** Saves her choice in Settings and shows it straight away (softly): she asked for it. */
export function setThemePref(pref: ThemePref): Theme {
  try {
    if (pref === 'auto') localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, pref);
  } catch {
    // Private browsing: it still applies for now.
  }
  const theme = resolveTheme(pref);
  applyTheme(theme);
  return theme;
}
