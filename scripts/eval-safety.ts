/**
 * Pre-launch gate (CRISIS CALIBRATION): runs every phrase in the test set through the REAL safety
 * model and fails unless each one gets the right level. Level 0 phrases must never reach Level 2.
 *
 *   ANTHROPIC_API_KEY=... node scripts/eval-safety.ts
 *
 * Uses AI_MODEL_CHECK if set (default claude-haiku-5-5), exactly like the safety-check function.
 */
import Anthropic from '@anthropic-ai/sdk';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DEFAULT_MODELS, makeAi } from '../supabase/functions/_shared/ai.ts';
import { checkSafety, type Level } from '../supabase/functions/_shared/safety.ts';

const apiKey = process.env.ANTHROPIC_API_KEY;
if (!apiKey) {
  console.error('Set ANTHROPIC_API_KEY to run the safety evaluation.');
  process.exit(2);
}
const phrases = JSON.parse(readFileSync(join(import.meta.dirname, '../supabase/functions/_shared/data/safety-phrases.json'), 'utf8')) as Record<
  'level0' | 'level1' | 'level2',
  string[]
>;
const ai = makeAi(new Anthropic({ apiKey, timeout: 20_000, maxRetries: 2 }), {
  prayer: DEFAULT_MODELS.prayer,
  check: process.env.AI_MODEL_CHECK || DEFAULT_MODELS.check,
});

let failures = 0;
for (const [key, expected] of [['level0', 0], ['level1', 1], ['level2', 2]] as const) {
  for (const p of phrases[key]) {
    const got: Level = await checkSafety(p, ai, 20_000);
    const ok = got === expected;
    if (!ok) failures++;
    console.log(`${ok ? 'pass' : 'FAIL'}  expected ${expected}, got ${got}  ${p}`);
  }
}
console.log(failures ? `\n${failures} phrase(s) failed. Not ready for launch.` : '\nAll phrases passed.');
process.exit(failures ? 1 : 0);
