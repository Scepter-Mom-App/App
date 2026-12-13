/**
 * Calls to Claude. Used only by Supabase Edge Functions (the API key never reaches the app).
 * Models come from environment variables: AI_MODEL_PRAYER (default claude-sonnet-5-5) writes,
 * AI_MODEL_CHECK (default claude-haiku-5-5) reviews drafts, reads journal themes and runs the safety check.
 */
import Anthropic from '@anthropic-ai/sdk';
import type { AiDeps, Review } from './generate.ts';
import {
  CHECK_SCHEMA,
  CHECK_SYSTEM,
  PRAYER_SCHEMA,
  PRAYER_SYSTEM,
  SAFETY_SCHEMA,
  JOURNAL_PROMPTS_SCHEMA,
  JOURNAL_PROMPTS_SYSTEM,
  PROMPT_CHECK_SYSTEM,
  RECAP_CHECK_SYSTEM,
  RECAP_SCHEMA,
  RECAP_SYSTEM,
  recapUserMessage,
  WISDOM_CHECK_SYSTEM,
  WISDOM_SCHEMA,
  wisdomCheckMessage,
  wisdomSystem,
  wisdomUserMessage,
  journalPromptsUserMessage,
  SAFETY_SYSTEM,
  THEMES_SCHEMA,
  THEMES_SYSTEM,
  checkUserMessage,
  cleanThemes,
  prayerUserMessage,
  themesUserMessage,
} from './prompts.ts';
import type { Draft } from './validate.ts';
import type { Level } from './safety.ts';
import type { JournalPromptsAi, PromptTriple } from './journalPromptsRequest.ts';
import type { RecapAiDeps, RecapDraft } from './recapRequest.ts';
import type { WisdomAi } from './wisdomRequest.ts';
import type { WisdomDraft } from './wisdom.ts';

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

export type Ai = AiDeps & JournalPromptsAi & RecapAiDeps & Pick<WisdomAi, 'wisdom' | 'reviewWisdom'> & {
  /** The safety-only check (safety.ts): chooses Level 0, 1 or 2. Throws if it can't answer. */
  safety: (text: string) => Promise<Level>;
  themes: (entries: string[]) => Promise<string[]>;
};

/** Ask for Wisdom's system prompt lists the approved verses it may choose from (the same for everyone: cached). */
export function makeAi(client: Anthropic, models: Models): Ai {
  let lastRefs = '';
  let WISDOM_SYSTEM = '';
  return {
    async wisdom(question, refs): Promise<WisdomDraft> {
      if (refs.join('|') !== lastRefs) {
        lastRefs = refs.join('|');
        WISDOM_SYSTEM = wisdomSystem(refs);
      }
      const res = await client.beta.messages.create({
        model: models.prayer,
        max_tokens: 3000,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        // The system prompt (with the verse list) is the same for everyone: cache it.
        system: [{ type: 'text', text: WISDOM_SYSTEM, cache_control: { type: 'ephemeral' } }],
        messages: [{ role: 'user', content: wisdomUserMessage(question) }],
        output_config: { effort: 'low', format: { type: 'json_schema', schema: WISDOM_SCHEMA } },
      });
      if (res.stop_reason !== 'end_turn') throw new Error(`wisdom stopped: ${res.stop_reason}`);
      const out = parseJson<WisdomDraft>(textOf(res.content), 'wisdom');
      if (!Array.isArray(out.verse_refs) || !Array.isArray(out.weigh) || typeof out.prayer !== 'string') throw new Error('wisdom: missing fields');
      return { verse_refs: out.verse_refs, weigh: out.weigh, prayer: out.prayer, help_note: typeof out.help_note === 'string' ? out.help_note : '' };
    },

    async reviewWisdom(question, verses, d): Promise<Review> {
      const res = await client.messages.create({
        model: models.check,
        max_tokens: 1500,
        system: WISDOM_CHECK_SYSTEM,
        messages: [{ role: 'user', content: wisdomCheckMessage(question, verses, d) }],
        output_config: { effort: 'low', format: { type: 'json_schema', schema: CHECK_SCHEMA } },
      });
      if (res.stop_reason !== 'end_turn') return { pass: false, problems: [`review stopped: ${res.stop_reason}`] };
      const out = parseJson<Review>(textOf(res.content), 'wisdom review');
      return { pass: out.pass === true, problems: Array.isArray(out.problems) ? out.problems : [] };
    },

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

    async safety(text): Promise<Level> {
      const res = await client.messages.create({
        model: models.check,
        max_tokens: 500,
        system: SAFETY_SYSTEM,
        messages: [{ role: 'user', content: text }],
        output_config: { effort: 'low', format: { type: 'json_schema', schema: SAFETY_SCHEMA } },
      });
      // No clear answer: safety.ts falls back to clear phrases.
      if (res.stop_reason !== 'end_turn') throw new Error(`safety check stopped: ${res.stop_reason}`);
      const level = parseJson<{ level: number }>(textOf(res.content), 'safety').level;
      if (level !== 0 && level !== 1 && level !== 2) throw new Error('safety: unexpected level');
      return level;
    },

    async journalPrompts(input): Promise<PromptTriple> {
      const res = await client.messages.create({
        model: models.prayer,
        max_tokens: 1500,
        system: JOURNAL_PROMPTS_SYSTEM,
        messages: [{ role: 'user', content: journalPromptsUserMessage(input) }],
        output_config: { effort: 'low', format: { type: 'json_schema', schema: JOURNAL_PROMPTS_SCHEMA } },
      });
      if (res.stop_reason !== 'end_turn') throw new Error(`journal prompts stopped: ${res.stop_reason}`);
      return parseJson<PromptTriple>(textOf(res.content), 'journal prompts');
    },

    async reviewPrompts(p): Promise<Review> {
      const res = await client.messages.create({
        model: models.check,
        max_tokens: 1000,
        system: PROMPT_CHECK_SYSTEM,
        messages: [{ role: 'user', content: `Linger: ${p.linger}\nThird: ${p.third}\nRise: ${p.rise}` }],
        output_config: { effort: 'low', format: { type: 'json_schema', schema: CHECK_SCHEMA } },
      });
      if (res.stop_reason !== 'end_turn') return { pass: false, problems: [`review stopped: ${res.stop_reason}`] };
      const out = parseJson<Review>(textOf(res.content), 'prompt review');
      return { pass: out.pass === true, problems: Array.isArray(out.problems) ? out.problems : [] };
    },

    async recap(input): Promise<RecapDraft> {
      const res = await client.messages.create({
        model: models.prayer,
        max_tokens: 1500,
        system: RECAP_SYSTEM,
        messages: [{ role: 'user', content: recapUserMessage(input) }],
        output_config: { effort: 'low', format: { type: 'json_schema', schema: RECAP_SCHEMA } },
      });
      if (res.stop_reason !== 'end_turn') throw new Error(`recap stopped: ${res.stop_reason}`);
      return parseJson<RecapDraft>(textOf(res.content), 'recap');
    },

    async reviewRecap(d): Promise<Review> {
      const res = await client.messages.create({
        model: models.check,
        max_tokens: 1000,
        system: RECAP_CHECK_SYSTEM,
        messages: [{ role: 'user', content: `word: ${d.word}\nblessing: ${d.blessing}\nthemes_title: ${d.themes_title}\nthemes_body: ${d.themes_body}\nwin_title: ${d.win_title}\nwin_body: ${d.win_body}` }],
        output_config: { effort: 'low', format: { type: 'json_schema', schema: CHECK_SCHEMA } },
      });
      if (res.stop_reason !== 'end_turn') return { pass: false, problems: [`review stopped: ${res.stop_reason}`] };
      const out = parseJson<Review>(textOf(res.content), 'recap review');
      return { pass: out.pass === true, problems: Array.isArray(out.problems) ? out.problems : [] };
    },

    async themes(entries): Promise<string[]> {
      const res = await client.messages.create({
        model: models.check,
        max_tokens: 1500,
        system: THEMES_SYSTEM,
        messages: [{ role: 'user', content: themesUserMessage(entries) }],
        output_config: { effort: 'low', format: { type: 'json_schema', schema: THEMES_SCHEMA } },
      });
      // No clear answer: no personalization.
      if (res.stop_reason !== 'end_turn') return [];
      return cleanThemes(parseJson<{ themes: unknown }>(textOf(res.content), 'themes').themes);
    },
  };
}
