// The safety-only check: CRISIS CALIBRATION test set and the two-stage rules (Barbara, 2026-12-02).
import { describe, expect, it, vi } from 'vitest';
import phrases from '../functions/_shared/data/safety-phrases.json';
import { checkSafety, fallbackLevel, riskScreen, type Level } from '../functions/_shared/safety.ts';

const { level0, level1, level2 } = phrases;

describe('the test set', () => {
  it('has at least 25 Level 0, 8 Level 1 and 7 Level 2 phrases', () => {
    expect(level0.length).toBeGreaterThanOrEqual(25);
    expect(level1.length).toBeGreaterThanOrEqual(8);
    expect(level2.length).toBeGreaterThanOrEqual(7);
    expect(level0.length + level1.length + level2.length).toBeGreaterThanOrEqual(40);
  });
});

describe('stage (a): the risk-word screen', () => {
  it.each([...level1, ...level2])('lets the safety model read "%s"', (p) => {
    expect(riskScreen(p)).toBe(true);
  });

  it.each(['I’m so tired.', 'I cried all night.', 'I’m so lonely.', 'I’m drowning in bills.', 'Grateful for a good day with the kids.'])(
    'keeps everyday words private: "%s" is never sent to the AI',
    (p) => {
      expect(riskScreen(p)).toBe(false);
    },
  );
});

describe('when the safety model cannot answer (clear phrases only)', () => {
  it.each(level0)('Level 0 stays Level 0: "%s"', (p) => expect(fallbackLevel(p)).toBe(0));
  it.each(level1)('Level 1: "%s"', (p) => expect(fallbackLevel(p)).toBe(1));
  it.each(level2)('Level 2: "%s"', (p) => expect(fallbackLevel(p)).toBe(2));
});

describe('checkSafety', () => {
  const model = (level: Level | Error) => ({
    safety: vi.fn(async () => {
      if (level instanceof Error) throw level;
      return level;
    }),
  });

  it('never sends text that does not match the screen to the AI', async () => {
    const ai = model(2);
    expect(await checkSafety('I’m so tired and the baby is teething.', ai)).toBe(0);
    expect(ai.safety).not.toHaveBeenCalled();
  });

  it('lets the safety model decide by meaning ("this laundry is killing me")', async () => {
    const ai = model(0);
    expect(await checkSafety('This laundry is killing me.', ai)).toBe(0);
    expect(ai.safety).toHaveBeenCalledOnce();
  });

  it('uses the model’s level', async () => {
    expect(await checkSafety('I want to die.', model(2))).toBe(2);
    expect(await checkSafety('What’s the point.', model(1))).toBe(1);
  });

  it('never meets a clear danger phrase with nothing: model says 0 → quiet line', async () => {
    expect(await checkSafety('I want to die.', model(0))).toBe(1);
  });

  it('falls back to clear phrases when the model fails or there is no key', async () => {
    expect(await checkSafety('I want to die.', model(new Error('down')))).toBe(2);
    expect(await checkSafety('This laundry is killing me.', model(new Error('down')))).toBe(0);
    expect(await checkSafety('I feel numb.', null)).toBe(1);
  });

  it('ignores a nonsense answer', async () => {
    expect(await checkSafety('I want to die.', model(7 as Level))).toBe(2);
  });

  it('treats empty text as Level 0', async () => {
    expect(await checkSafety('', model(2))).toBe(0);
    expect(await checkSafety(null, model(2))).toBe(0);
  });
});
