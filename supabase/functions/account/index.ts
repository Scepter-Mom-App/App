// Supabase Edge Function: account (delete my account). All logic lives in ../_shared/accountRequest.ts (tested).
// Deployed with --no-verify-jwt; it checks her session itself.
import Stripe from 'stripe';
import { createClient } from '@supabase/supabase-js';
import { handleAccount, supabaseAccountStore } from '../_shared/accountRequest.ts';
import { safely } from '../_shared/dailyPrayer.ts';

const env = (k: string) => Deno.env.get(k) ?? '';

const admin = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), {
  auth: { persistSession: false, autoRefreshToken: false },
});
const stripe = env('STRIPE_SECRET_KEY') ? new Stripe(env('STRIPE_SECRET_KEY'), { httpClient: Stripe.createFetchHttpClient() }) : null;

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
  return safely(cors, () => handleAccount(req, { store: supabaseAccountStore(admin), stripe }, cors));
});
