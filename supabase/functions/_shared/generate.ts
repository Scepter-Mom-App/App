/**
 * The daily-prayer pipeline, independent of any particular AI client so it can be tested:
 *   write -> rule checks -> AI safety review -> (one regeneration) -> fallback.
 */
import type { PrayerInput } from './prompts.ts';
import { validateDraft, type Draft } from './validate.ts';

export type Review = { pass: boolean; problems: string[] };

export type AiDeps = {
  write: (input: PrayerInput) => Promise<Draft>;
  review: (input: PrayerInput, draft: Draft) => Promise<Review>;
};

export type Outcome =
  | { source: 'ai'; draft: Draft; attempts: number }
  | { source: 'fallback'; reason: string; attempts: number };

/** Two attempts at most (the first, and one regeneration). Any error or failed check falls back. */
export async function generatePrayer(input: PrayerInput, ai: AiDeps, attempts = 2): Promise<Outcome> {
  let last = 'not attempted';
  for (let n = 1; n <= attempts; n++) {
    try {
      const raw = await ai.write(input);
      const draft = { prayer: raw.prayer.trim(), step: raw.step.trim() };
      const problems = validateDraft(draft, input.verseRef, input.verseText);
      if (problems.length) {
        last = `rules: ${problems.join('; ')}`;
        continue;
      }
      const review = await ai.review(input, draft);
      if (!review.pass) {
        last = `review: ${review.problems.join('; ') || 'failed'}`;
        continue;
      }
      return { source: 'ai', draft, attempts: n };
    } catch (e) {
      last = `error: ${e instanceof Error ? e.message : String(e)}`;
    }
  }
  return { source: 'fallback', reason: last, attempts };
}

/** Rejects if the promise takes longer than `ms`. */
export function withTimeout<T>(p: Promise<T>, ms: number, label = 'AI'): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`${label} took longer than ${ms} ms`)), ms);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      },
    );
  });
}
