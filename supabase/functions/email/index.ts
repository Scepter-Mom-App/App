// Supabase Edge Function: email. "Send me prayers and updates by email" (MailerLite) and the answer to the question in
// the cancellation email. All logic lives in ../_shared/emailRequest.ts (tested). Never logs her answer or her email.
import Anthropic from '@anthropic-ai/sdk';
import { createClient } from '@supabase/supabase-js';
import { DEFAULT_MODELS, makeAi } from '../_shared/ai.ts';
import { safely } from '../_shared/dailyPrayer.ts';
import { handleEmail, supabaseEmailStore } from '../_shared/emailRequest.ts';
import { mailerLite } from '../_shared/mailerlite.ts';

const env = (k: string) => Deno.env.get(k) ?? '';

const admin = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), {
  auth: { persistSession: false, autoRefreshToken: false },
});

const apiKey = env('ANTHROPIC_API_KEY');
const ai = apiKey
  ? makeAi(new Anthropic({ apiKey, timeout: 8_000, maxRetries: 1 }), {
      prayer: env('AI_MODEL_PRAYER') || DEFAULT_MODELS.prayer,
      check: env('AI_MODEL_CHECK') || DEFAULT_MODELS.check,
    })
  : null; // No key yet: clear phrases decide (safety.ts fallbackLevel).

const list = env('MAILERLITE_API_KEY') ? mailerLite(env('MAILERLITE_API_KEY')) : undefined;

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
  return safely(cors, () => handleEmail(req, { store: supabaseEmailStore(admin), list, ai }, cors));
});
