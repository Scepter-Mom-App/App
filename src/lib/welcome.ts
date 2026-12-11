/**
 * The first-time welcome (Barbara, 2026-12-08; approved demo "First-time welcome"): plays once, right after
 * sign-in, on her very first open. Where she is in it is kept on this phone, so if she closes Scepter partway
 * she picks up where she left off. Her optional sentence is never kept here.
 *
 * Replay without a new account: open the app with ?welcome=replay. That plays the whole welcome as a preview:
 * nothing is saved to her account, no new prayer is written (today's prayer is shown, or a prepared one).
 */
export type WelcomeStep = 'welcome' | 'name' | 'hello' | 'children' | 'promise' | 'consent' | 'journal' | 'heart' | 'prayer';

export type WelcomeState = {
  user: string;
  step: WelcomeStep;
  /** What's on her heart (category ids), so a resume keeps her choice. */
  picked: string[];
  /** ?welcome=replay: a walkthrough that saves nothing. */
  preview?: boolean;
};

export const WELCOME_KEY = 'scepter.welcome';
export const REPLAY_PARAM = 'welcome';

/** Timings from the approved demo. */
export const WELCOME = {
  /** "Hi, Barbara." moves on by itself after this, or on a tap. */
  helloMs: 4000,
  /** The reminder card slides up this long after her prayer appears (later for a long prayer). */
  sheetAfterMs: 5200,
  /** …and never sooner than this after the prayer's last line has settled. */
  sheetAfterLastLineMs: 2000,
  /** In the replay, the orb breathes this long before today's prayer is shown. */
  previewWaitMs: 3000,
};

/** The four thin lines at the top: which one is current. */
export function progressIndex(step: WelcomeStep): number {
  if (step === 'welcome') return 0;
  if (step === 'name') return 1;
  if (step === 'heart' || step === 'prayer') return 3;
  return 2;
}

export function readWelcome(user: string): WelcomeState | null {
  try {
    const raw = localStorage.getItem(WELCOME_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as WelcomeState;
    return s && s.user === user && typeof s.step === 'string' ? { ...s, picked: Array.isArray(s.picked) ? s.picked : [] } : null;
  } catch {
    return null;
  }
}

export function saveWelcome(s: WelcomeState): void {
  try {
    localStorage.setItem(WELCOME_KEY, JSON.stringify(s));
  } catch {
    /* private mode: the welcome still plays, it just can't resume */
  }
}

export function clearWelcome(): void {
  try {
    localStorage.removeItem(WELCOME_KEY);
  } catch {
    /* nothing to clear */
  }
}

/** ?welcome=replay: start the preview from the beginning. */
export function startReplay(user: string): void {
  saveWelcome({ user, step: 'welcome', picked: [], preview: true });
}
