// Supabase Edge Function: billing (Stripe Checkout and Customer Portal).
// All logic lives in ../_shared/billing.ts (tested).
import Stripe from 'stripe';
import { createClient } from '@supabase/supabase-js';
import { handleBilling, supabaseBillingStore } from '../_shared/billing.ts';
import { safely } from '../_shared/dailyPrayer.ts';

const env = (k: string) => Deno.env.get(k) ?? '';

const admin = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), {
  auth: { persistSession: false, autoRefreshToken: false },
});
// Created only once a key is set: the Stripe library refuses to start without one.
const stripe = env('STRIPE_SECRET_KEY') ? new Stripe(env('STRIPE_SECRET_KEY'), { httpClient: Stripe.createFetchHttpClient() }) : null;

// Where Stripe sends her back. Must end with "/".
const APP_URL = env('APP_URL') || 'https://scepter-mom-app.github.io/App/';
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
  if (!stripe) {
    return new Response(JSON.stringify({ error: 'payments not set up yet' }), { status: 503, headers: { ...cors, 'Content-Type': 'application/json' } });
  }
  return safely(cors, () => handleBilling(req, { stripe, store: supabaseBillingStore(admin), appUrl: APP_URL }, cors));
});
