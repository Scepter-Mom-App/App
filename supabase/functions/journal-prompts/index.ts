// Supabase Edge Function: journal-prompts. All logic lives in ../_shared/journalPromptsRequest.ts (tested).
import Anthropic from '@anthropic-ai/sdk';
import { createClient } from '@supabase/supabase-js';
import { DEFAULT_MODELS, makeAi } from '../_shared/ai.ts';
import { safely } from '../_shared/dailyPrayer.ts';
import { handleJournalPrompts, type JournalPromptsStore } from '../_shared/journalPromptsRequest.ts';
import { JOURNAL_LIBRARY } from '../_shared/journalLibrary.ts';
import { aiTurnedOff } from '../_shared/switches.ts';

const env = (k: string) => Deno.env.get(k) ?? '';

const admin = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), {
  auth: { persistSession: false, autoRefreshToken: false },
});

const apiKey = env('ANTHROPIC_API_KEY');
const ai = apiKey
  ? makeAi(new Anthropic({ apiKey, timeout: 12_000, maxRetries: 1 }), {
      prayer: env('AI_MODEL_PRAYER') || DEFAULT_MODELS.prayer,
      check: env('AI_MODEL_CHECK') || DEFAULT_MODELS.check,
    })
  : null; // No key yet: the library prompts, exactly as written.

const store: JournalPromptsStore = {
  async userFromToken(token) {
    const { data, error } = await admin.auth.getUser(token);
    return error || !data.user ? null : data.user.id;
  },
  async membershipStatus(userId) {
    // Stripe status, or 'gift' during a free year from a gift or church code.
    const { data, error } = await admin.rpc('membership_status', { p_user: userId });
    if (error) throw error;
    return (data as string | null) ?? null;
  },
  async personalizationEnabled(userId) {
    const { data, error } = await admin.from('profiles').select('personalization_enabled').eq('id', userId).maybeSingle();
    if (error) throw error;
    return Boolean(data?.personalization_enabled);
  },
  async journalForPersonalization(userId, since) {
    // Never select from journal_entries directly: this function excludes locked entries
    // and returns nothing unless personalization is on.
    const { data, error } = await admin.rpc('personalization_journal', { p_user: userId, p_since: since });
    if (error) throw error;
    return ((data ?? []) as { body: string }[]).map((r) => r.body);
  },
  async aiCallsSince(userId, since) {
    const { count, error } = await admin.from('ai_calls').select('id', { count: 'exact', head: true }).eq('user_id', userId).gte('created_at', since.toISOString());
    if (error) throw error;
    return count ?? 0;
  },
  async logAiCalls(userId, kinds) {
    const { error } = await admin.from('ai_calls').insert(kinds.map((kind) => ({ user_id: userId, kind })));
    if (error) throw error;
  },
};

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
    handleJournalPrompts(req, { store, ai: (await aiTurnedOff(admin)) ? null : ai, categories: Object.keys(JOURNAL_LIBRARY), dailyAiLimit: Number(env('AI_DAILY_LIMIT')) || 20 }, cors),
  );
});
