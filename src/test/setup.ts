import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';
import { REVEAL } from '../lib/prayerReveal';

// The orb's minimum ~1.5 s is checked in prayerReveal.test.tsx; elsewhere it would only slow tests down.
REVEAL.minWaitMs = 0;

afterEach(() => {
  cleanup();
  sessionStorage.clear();
  localStorage.clear();
});
