// Supabase Edge Function: stripe-webhook. Stripe calls this when a membership changes.
// It verifies Stripe's signature itself (deployed with --no-verify-jwt). Logic: ../_shared/billing.ts.
import Stripe from 'stripe';
import { createClient } from '@supabase/supabase-js';
import { handleStripeWebhook, supabaseBillingStore } from '../_shared/billing.ts';
import { resendSender, supabaseGiftStore } from '../_shared/gifts.ts';
import { supabaseChurchStore } from '../_shared/church.ts';
import { supabaseAlertStore } from '../_shared/foundingAlerts.ts';
import { supabaseCancelStore } from '../_shared/cancellation.ts';
import { mailerLite } from '../_shared/mailerlite.ts';

const env = (k: string) => Deno.env.get(k) ?? '';

const admin = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), {
  auth: { persistSession: false, autoRefreshToken: false },
});
// Created only once a key is set: the Stripe library refuses to start without one.
const stripe = env('STRIPE_SECRET_KEY') ? new Stripe(env('STRIPE_SECRET_KEY'), { httpClient: Stripe.createFetchHttpClient() }) : null;
const cryptoProvider = Stripe.createSubtleCryptoProvider();
const APP_URL = env('APP_URL') || 'https://app.scepter.mom/';
// Gift emails go out through Resend. Without the key, gift payments answer 500 and Stripe retries
// for up to three days, so nothing is lost while the key is being set.
const gifts = env('RESEND_API_KEY')
  ? { store: supabaseGiftStore(admin), sendEmail: resendSender(env('RESEND_API_KEY')), appUrl: APP_URL }
  : undefined;
// Church sponsorships: the same rule (no key → 500 → Stripe retries).
const churches = env('RESEND_API_KEY')
  ? { store: supabaseChurchStore(admin), sendEmail: resendSender(env('RESEND_API_KEY')), appUrl: APP_URL }
  : undefined;
// Founding alerts (450 and 500) to the admins' sign-in emails, through the same sender.
const alerts = env('RESEND_API_KEY') ? { store: supabaseAlertStore(admin), sendEmail: resendSender(env('RESEND_API_KEY')) } : undefined;

// Cancellation (Barbara, 2026-12-09): her email through Resend; MailerLite groups once MAILERLITE_API_KEY is set.
const cancels = {
  store: supabaseCancelStore(admin),
  sendEmail: env('RESEND_API_KEY') ? resendSender(env('RESEND_API_KEY')) : undefined,
  list: env('MAILERLITE_API_KEY') ? mailerLite(env('MAILERLITE_API_KEY')) : undefined,
  appUrl: APP_URL,
};

Deno.serve(async (req) => {
  if (!stripe || !env('STRIPE_WEBHOOK_SECRET')) return new Response('payments not set up yet', { status: 503 });
  try {
    return await handleStripeWebhook(req, {
      stripe,
      store: supabaseBillingStore(admin),
      webhookSecret: env('STRIPE_WEBHOOK_SECRET'),
      cryptoProvider,
      gifts,
      churches,
      alerts,
      cancels,
    });
  } catch (e) {
    const err = e as { name?: string; message?: string };
    console.error('stripe-webhook failed:', err?.name ?? 'Error', String(err?.message ?? e).slice(0, 300));
    // 500 tells Stripe to retry later.
    return new Response('error', { status: 500 });
  }
});
