// Supabase Edge Function: safety-check. All logic lives in ../_shared/safetyCheck.ts (tested).
// Never logs or stores her text: errors are reported by name only.
import Anthropic from '@anthropic-ai/sdk';
import { createClient } from '@supabase/supabase-js';
import { DEFAULT_MODELS, makeAi } from '../_shared/ai.ts';
import { safely } from '../_shared/dailyPrayer.ts';
import { handleSafetyCheck } from '../_shared/safetyCheck.ts';
import phrases from '../_shared/data/safety-phrases.json' with { type: 'json' };

const env = (k: string) => Deno.env.get(k) ?? '';

const admin = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), {
  auth: { persistSession: false, autoRefreshToken: false },
});

const apiKey = env('ANTHROPIC_API_KEY');
// The admin safety test allows the model longer, like scripts/eval-safety.ts.
const evalAi = apiKey
  ? makeAi(new Anthropic({ apiKey, timeout: 20_000, maxRetries: 2 }), {
      prayer: env('AI_MODEL_PRAYER') || DEFAULT_MODELS.prayer,
      check: env('AI_MODEL_CHECK') || DEFAULT_MODELS.check,
    })
  : null;
const ai = apiKey
  ? makeAi(new Anthropic({ apiKey, timeout: 8_000, maxRetries: 1 }), {
      prayer: env('AI_MODEL_PRAYER') || DEFAULT_MODELS.prayer,
      check: env('AI_MODEL_CHECK') || DEFAULT_MODELS.check,
    })
  : null; // No key yet: clear phrases decide (safety.ts fallbackLevel).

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
  return safely(cors, () =>
    handleSafetyCheck(
      req,
      {
        async userFromToken(token) {
          const { data, error } = await admin.auth.getUser(token);
          return error || !data.user ? null : data.user.id;
        },
        ai,
        evaluation: {
          async isAdmin(token) {
            const asHer = createClient(env('SUPABASE_URL'), env('SUPABASE_ANON_KEY'), {
              auth: { persistSession: false, autoRefreshToken: false },
              global: { headers: { Authorization: `Bearer ${token}` } },
            });
            const { data, error } = await asHer.rpc('is_admin');
            return !error && data === true;
          },
          ai: evalAi,
          phrases,
        },
      },
      cors,
    ),
  );
});
