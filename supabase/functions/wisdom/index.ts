// Supabase Edge Function: wisdom (Ask for Wisdom). All logic lives in ../_shared/wisdomRequest.ts (tested).
// Her question is never stored or logged.
import Anthropic from '@anthropic-ai/sdk';
import { createClient } from '@supabase/supabase-js';
import { DEFAULT_MODELS, makeAi } from '../_shared/ai.ts';
import { safely } from '../_shared/dailyPrayer.ts';
import { handleWisdom, supabaseWisdomStore } from '../_shared/wisdomRequest.ts';
import { libraryRefs } from '../_shared/wisdom.ts';
import verses from '../_shared/data/verses.json' with { type: 'json' };
import { removedVerses, withoutRemoved } from '../_shared/picker.ts';
import library from '../_shared/data/verse-library.json' with { type: 'json' };

const env = (k: string) => Deno.env.get(k) ?? '';

const admin = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), {
  auth: { persistSession: false, autoRefreshToken: false },
});

const apiKey = env('ANTHROPIC_API_KEY');
const ai = apiKey
  ? makeAi(
      new Anthropic({ apiKey, timeout: 25_000, maxRetries: 1 }),
      { prayer: env('AI_MODEL_PRAYER') || DEFAULT_MODELS.prayer, check: env('AI_MODEL_CHECK') || DEFAULT_MODELS.check },
      libraryRefs(library),
    )
  : null; // No key: pre-written answers only.

const ALLOWED = (env('ALLOWED_ORIGINS') || 'https://scepter-mom-app.github.io,https://app.scepter.mom,http://localhost:5173')
  .split(',')
  .map((s) => s.trim());

Deno.serve((req) => {
  const origin = req.headers.get('Origin') ?? '';
  const cors: Record<string, string> = {
    'Access-Control-Allow-Origin': ALLOWED.includes(origin) ? origin : ALLOWED[0],
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-retry-count, traceparent, tracestate, baggage, x-region',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
  return safely(cors, async () =>
    handleWisdom(
      req,
      { store: supabaseWisdomStore(admin), ai, library: withoutRemoved(library, await removedVerses(admin)), verses: verses.verses, dailyAiLimit: Number(env('AI_DAILY_LIMIT')) || 20 },
      cors,
    ),
  );
});
