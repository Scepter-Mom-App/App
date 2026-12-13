// Supabase Edge Function: church (scepter.mom/churches: the price, and Stripe Checkout for a church's memberships).
// No account needed (deployed with --no-verify-jwt). Codes and the email are made by stripe-webhook after payment.
// All logic lives in ../_shared/church.ts (tested).
import Stripe from 'stripe';
import { handleChurch } from '../_shared/church.ts';
import { safely } from '../_shared/dailyPrayer.ts';

const env = (k: string) => Deno.env.get(k) ?? '';

// Created only once a key is set: the Stripe library refuses to start without one.
const stripe = env('STRIPE_SECRET_KEY') ? new Stripe(env('STRIPE_SECRET_KEY'), { httpClient: Stripe.createFetchHttpClient() }) : null;

// The landing page, where Stripe sends the church back. Must end with "/".
const SITE_URL = env('SITE_URL') || 'https://scepter.mom/';
// The form lives on the landing page, so it is always allowed here (whatever ALLOWED_ORIGINS says).
const ALLOWED = [
  'https://scepter.mom',
  'https://www.scepter.mom',
  ...(env('ALLOWED_ORIGINS') || 'https://app.scepter.mom,http://localhost:5173').split(',').map((s) => s.trim()),
];

Deno.serve((req) => {
  const origin = req.headers.get('Origin') ?? '';
  const cors: Record<string, string> = {
    'Access-Control-Allow-Origin': ALLOWED.includes(origin) ? origin : ALLOWED[0],
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
  if (!stripe) {
    return new Response(JSON.stringify({ error: 'payments not set up yet' }), { status: 503, headers: { ...cors, 'Content-Type': 'application/json' } });
  }
  return safely(cors, () => handleChurch(req, { stripe, siteUrl: SITE_URL }, cors));
});
