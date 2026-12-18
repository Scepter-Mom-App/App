// Supabase Edge Function: daily-prayer. All logic lives in ../_shared/dailyPrayer.ts (tested).
import Anthropic from '@anthropic-ai/sdk';
import { createClient } from '@supabase/supabase-js';
import { DEFAULT_MODELS, makeAi } from '../_shared/ai.ts';
import { handleDailyPrayer, safely, supabaseStore } from '../_shared/dailyPrayer.ts';
import verses from '../_shared/data/verses.json' with { type: 'json' };
import { servedLibrary } from '../_shared/picker.ts';
import library from '../_shared/data/verse-library.json' with { type: 'json' };
import fallbacks from '../_shared/data/fallback-prayers.json' with { type: 'json' };
import { aiTurnedOff } from '../_shared/switches.ts';

const env = (k: string) => Deno.env.get(k) ?? '';

const admin = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), {
  auth: { persistSession: false, autoRefreshToken: false },
});

const apiKey = env('ANTHROPIC_API_KEY');
const ai = apiKey
  ? makeAi(new Anthropic({ apiKey, timeout: 20_000, maxRetries: 1 }), {
      prayer: env('AI_MODEL_PRAYER') || DEFAULT_MODELS.prayer,
      check: env('AI_MODEL_CHECK') || DEFAULT_MODELS.check,
    })
  : null; // No key yet: every prayer comes from the pre-written fallbacks.

const ALLOWED = (env('ALLOWED_ORIGINS') || 'https://scepter-mom-app.github.io,https://app.scepter.mom,http://localhost:5173')
  .split(',')
  .map((s) => s.trim());

Deno.serve((req) => {
  const origin = req.headers.get('Origin') ?? '';
  const cors: Record<string, string> = {
    'Access-Control-Allow-Origin': ALLOWED.includes(origin) ? origin : ALLOWED[0],
    // Every header the Supabase SDK may send (from @supabase/supabase-js/cors).
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-retry-count, traceparent, tracestate, baggage, x-region',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
  return safely(cors, async () => handleDailyPrayer(
    req,
    {
      store: supabaseStore(admin),
      ai: (await aiTurnedOff(admin)) ? null : ai,
      library: await servedLibrary(library, admin),
      verses: verses.verses,
      fallbacks,
      dailyAiLimit: Number(env('AI_DAILY_LIMIT')) || 20,
    },
    cors,
  ));
});
