// Supabase Edge Function: reminders (morning reminders). All logic lives in ../_shared/remindersRequest.ts (tested).
// Deployed with --no-verify-jwt: "key" is public, and "send" only delivers what is due (called by pg_cron).
import { createClient } from '@supabase/supabase-js';
import { safely } from '../_shared/dailyPrayer.ts';
import { handleReminders, supabaseRemindersStore } from '../_shared/remindersRequest.ts';
import { supabaseYearEndingStore } from '../_shared/church.ts';
import { resendSender } from '../_shared/gifts.ts';

const env = (k: string) => Deno.env.get(k) ?? '';

const admin = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), {
  auth: { persistSession: false, autoRefreshToken: false },
});

// Where a tapped reminder opens. Must end with "/".
const APP_URL = env('APP_URL') || 'https://app.scepter.mom/';
// Who is sending, for the push services (a website address is allowed by the standard).
const SUBJECT = env('PUSH_SUBJECT') || 'https://scepter.mom';
const ALLOWED = (env('ALLOWED_ORIGINS') || 'https://scepter-mom-app.github.io,https://app.scepter.mom,http://localhost:5173')
  .split(',')
  .map((s) => s.trim());

// 14 days before a church-sponsored year ends: one email (only once the email key is set).
const yearEndings = env('RESEND_API_KEY')
  ? { ...supabaseYearEndingStore(admin), sendEmail: resendSender(env('RESEND_API_KEY')), appUrl: APP_URL }
  : undefined;

Deno.serve((req) => {
  const origin = req.headers.get('Origin') ?? '';
  const cors: Record<string, string> = {
    'Access-Control-Allow-Origin': ALLOWED.includes(origin) ? origin : ALLOWED[0],
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-retry-count, traceparent, tracestate, baggage, x-region',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
  return safely(cors, () => handleReminders(req, { store: supabaseRemindersStore(admin), appUrl: APP_URL, subject: SUBJECT, yearEndings }, cors));
});
