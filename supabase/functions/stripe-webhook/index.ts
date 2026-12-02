// Supabase Edge Function: stripe-webhook. Stripe calls this when a membership changes.
// It verifies Stripe's signature itself (deployed with --no-verify-jwt). Logic: ../_shared/billing.ts.
import Stripe from 'stripe';
import { createClient } from '@supabase/supabase-js';
import { handleStripeWebhook, supabaseBillingStore } from '../_shared/billing.ts';

const env = (k: string) => Deno.env.get(k) ?? '';

const admin = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), {
  auth: { persistSession: false, autoRefreshToken: false },
});
const stripe = new Stripe(env('STRIPE_SECRET_KEY'), { httpClient: Stripe.createFetchHttpClient() });
const cryptoProvider = Stripe.createSubtleCryptoProvider();

Deno.serve(async (req) => {
  try {
    return await handleStripeWebhook(req, {
      stripe,
      store: supabaseBillingStore(admin),
      webhookSecret: env('STRIPE_WEBHOOK_SECRET'),
      cryptoProvider,
    });
  } catch (e) {
    const err = e as { name?: string; message?: string };
    console.error('stripe-webhook failed:', err?.name ?? 'Error', String(err?.message ?? e).slice(0, 300));
    // 500 tells Stripe to retry later.
    return new Response('error', { status: 500 });
  }
});
