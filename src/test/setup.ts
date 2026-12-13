import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';
import { REVEAL } from '../lib/prayerReveal';
import { WELCOME } from '../lib/welcome';
import { approveAllVerses } from '../lib/verseRemovals';

// The orb's minimum ~1.5 s is checked in prayerReveal.test.tsx; elsewhere it would only slow tests down.
REVEAL.minWaitMs = 0;
// The welcome's reminder card and replay wait are timed in welcome.test.tsx; elsewhere they come at once.
WELCOME.sheetAfterMs = 0;
WELCOME.sheetAfterLastLineMs = -1_000_000;
WELCOME.previewWaitMs = 0;
// Only approved verses are shown (Barbara, 2026-12-13). Tests start with every verse approved; verseReview.test.tsx checks the rule.
approveAllVerses();

afterEach(() => {
  cleanup();
  sessionStorage.clear();
  localStorage.clear();
  approveAllVerses();
});
