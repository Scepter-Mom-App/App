// The safety-check function (SAFETY AND LEGAL 1): her text is read only to choose a level.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { handleSafetyCheck, type SafetyCheckDeps } from '../functions/_shared/safetyCheck.ts';
import { safely } from '../functions/_shared/dailyPrayer.ts';
import type { Level } from '../functions/_shared/safety.ts';

const post = (body: unknown, token = 'good-token') =>
  new Request('https://x/safety-check', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

const deps = (level: Level | Error = 0): SafetyCheckDeps & { ai: { safety: ReturnType<typeof vi.fn> } } => ({
  userFromToken: async (t) => (t === 'good-token' ? 'user-1' : null),
  ai: {
    safety: vi.fn(async () => {
      if (level instanceof Error) throw level;
      return level;
    }),
  },
});

afterEach(() => vi.restoreAllMocks());

describe('safety-check function', () => {
  it('needs her session', async () => {
    expect((await handleSafetyCheck(post({ text: 'hi' }, 'bad'), deps())).status).toBe(401);
  });

  it('needs text', async () => {
    expect((await handleSafetyCheck(post({}), deps())).status).toBe(400);
  });

  it('returns Level 0 for everyday words without sending them to the AI', async () => {
    const d = deps(2);
    const res = await handleSafetyCheck(post({ text: 'Tired, but the kids laughed at dinner.' }), d);
    expect(await res.json()).toEqual({ level: 0 });
    expect(d.ai.safety).not.toHaveBeenCalled();
  });

  it('returns the safety model’s level for text that matches the screen', async () => {
    const d = deps(2);
    expect(await (await handleSafetyCheck(post({ text: 'I don’t want to wake up tomorrow.' }), d)).json()).toEqual({ level: 2 });
  });

  it('still finds Level 2 when the model is down', async () => {
    expect(await (await handleSafetyCheck(post({ text: 'I want to die.' }), deps(new Error('down')))).json()).toEqual({ level: 2 });
  });

  it('never logs her text, even when something fails', async () => {
    const logs: unknown[] = [];
    for (const m of ['log', 'info', 'warn', 'error', 'debug'] as const) vi.spyOn(console, m).mockImplementation((...a) => logs.push(a));
    const secret = 'I want to die, said in a locked entry';
    await safely({}, () => handleSafetyCheck(post({ text: secret }), deps(1)));
    const broken: SafetyCheckDeps = {
      userFromToken: async () => {
        throw new Error('auth down');
      },
      ai: null,
    };
    const res = await safely({}, () => handleSafetyCheck(post({ text: secret }), broken));
    expect(res.status).toBe(500);
    expect(JSON.stringify(logs)).not.toContain('locked entry');
  });
});
