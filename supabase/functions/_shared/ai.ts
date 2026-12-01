/**
 * Calls to Claude. Used only by Supabase Edge Functions (the API key never reaches the app).
 * Models come from environment variables: AI_MODEL_PRAYER (default claude-sonnet-5-5) writes,
 * AI_MODEL_CHECK (default claude-haiku-5-5) reviews drafts and screens for crisis.
 */
import Anthropic from '@anthropic-ai/sdk';
import type { AiDeps, Review } from './generate.ts';
import {
  CHECK_SCHEMA,
  CHECK_SYSTEM,
  CRISIS_SCHEMA,
  CRISIS_SYSTEM,
  PRAYER_SCHEMA,
  PRAYER_SYSTEM,
  THEMES_SCHEMA,
  THEMES_SYSTEM,
  checkUserMessage,
  cleanThemes,
  prayerUserMessage,
  themesUserMessage,
} from './prompts.ts';
import type { Draft } from './validate.ts';

export type Models = { prayer: string; check: string };

export const DEFAULT_MODELS: Models = { prayer: 'claude-sonnet-5-5', check: 'claude-haiku-5-5' };

function textOf(content: Array<{ type: string }>): string {
  const parts: string[] = [];
  for (const block of content) if (block.type === 'text') parts.push((block as { type: 'text'; text: string }).text);
  return parts.join('');
}

function parseJson<T>(text: string, what: string): T {
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error(`${what}: response was not valid JSON`);
  }
}

export type Themes = { themes: string[]; crisis: boolean };

export type Ai = AiDeps & {
  crisis: (note: string) => Promise<boolean>;
  themes: (entries: string[]) => Promise<Themes>;
};

export function makeAi(client: Anthropic, models: Models): Ai {
  return {
    async write(input): Promise<Draft> {
      const res = await client.beta.messages.create({
        model: models.prayer,
        max_tokens: 4000,
        // If the model declines, Anthropic re-runs the request on a suitable fallback model.
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        system: PRAYER_SYSTEM,
        messages: [{ role: 'user', content: prayerUserMessage(input) }],
        output_config: { effort: 'low', format: { type: 'json_schema', schema: PRAYER_SCHEMA } },
      });
      if (res.stop_reason === 'refusal') throw new Error('the prayer model declined');
      if (res.stop_reason === 'max_tokens') throw new Error('the prayer was cut off');
      const out = parseJson<Draft>(textOf(res.content), 'prayer');
      if (typeof out.prayer !== 'string' || typeof out.step !== 'string') throw new Error('prayer: missing fields');
      return out;
    },

    async review(input, draft): Promise<Review> {
      const res = await client.messages.create({
        model: models.check,
        max_tokens: 2000,
        system: CHECK_SYSTEM,
        messages: [{ role: 'user', content: checkUserMessage(input, draft) }],
        output_config: { effort: 'low', format: { type: 'json_schema', schema: CHECK_SCHEMA } },
      });
      // A refusal or a cut-off review counts as a failed review, never a pass.
      if (res.stop_reason !== 'end_turn') return { pass: false, problems: [`review stopped: ${res.stop_reason}`] };
      const out = parseJson<Review>(textOf(res.content), 'review');
      return { pass: out.pass === true, problems: Array.isArray(out.problems) ? out.problems : [] };
    },

    async crisis(note): Promise<boolean> {
      const res = await client.messages.create({
        model: models.check,
        max_tokens: 1000,
        system: CRISIS_SYSTEM,
        messages: [{ role: 'user', content: note }],
        output_config: { effort: 'low', format: { type: 'json_schema', schema: CRISIS_SCHEMA } },
      });
      // If the screen can't give a clear answer, err toward showing support.
      if (res.stop_reason !== 'end_turn') return true;
      return parseJson<{ crisis: boolean }>(textOf(res.content), 'crisis').crisis !== false;
    },

    async themes(entries): Promise<Themes> {
      const res = await client.messages.create({
        model: models.check,
        max_tokens: 1500,
        system: THEMES_SYSTEM,
        messages: [{ role: 'user', content: themesUserMessage(entries) }],
        output_config: { effort: 'low', format: { type: 'json_schema', schema: THEMES_SCHEMA } },
      });
      // No clear answer: no personalization, and err toward showing support.
      if (res.stop_reason !== 'end_turn') return { themes: [], crisis: true };
      const out = parseJson<{ themes: unknown; crisis: boolean }>(textOf(res.content), 'themes');
      return { themes: cleanThemes(out.themes), crisis: out.crisis !== false };
    },
  };
}
