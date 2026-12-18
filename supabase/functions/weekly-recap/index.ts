// Supabase Edge Function: weekly-recap ("Your week with God"). All logic lives in ../_shared/recapRequest.ts (tested).
import Anthropic from '@anthropic-ai/sdk';
import { createClient } from '@supabase/supabase-js';
import { DEFAULT_MODELS, makeAi } from '../_shared/ai.ts';
import { safely } from '../_shared/dailyPrayer.ts';
import { handleWeeklyRecap, type RecapStore } from '../_shared/recapRequest.ts';
import type { RecapAi } from '../_shared/recap.ts';
import { servedLibrary } from '../_shared/picker.ts';
import library from '../_shared/data/verse-library.json' with { type: 'json' };
import { aiTurnedOff } from '../_shared/switches.ts';

const env = (k: string) => Deno.env.get(k) ?? '';

const admin = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), {
  auth: { persistSession: false, autoRefreshToken: false },
});

const apiKey = env('ANTHROPIC_API_KEY');
const ai = apiKey
  ? makeAi(new Anthropic({ apiKey, timeout: 15_000, maxRetries: 1 }), {
      prayer: env('AI_MODEL_PRAYER') || DEFAULT_MODELS.prayer,
      check: env('AI_MODEL_CHECK') || DEFAULT_MODELS.check,
    })
  : null; // No key yet: words chosen ahead of time.

const RECAP_COLUMNS = 'week_start, word, blessing, themes_title, themes_body, win_title, win_body, verse_ref, verse_category, source, seen_pages';

const store: RecapStore = {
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
  async weekPrayers(userId, start, end) {
    const { data, error } = await admin.from('prayers').select('categories, celebration').eq('user_id', userId).gte('prayer_date', start).lte('prayer_date', end);
    if (error) throw error;
    return (data ?? []) as { categories: string[]; celebration: boolean }[];
  },
  async journalWeek(userId, start) {
    // Never select from journal_entries directly: dates and categories of unlocked entries only.
    const { data, error } = await admin.rpc('recap_journal_week', { p_user: userId, p_start: start });
    if (error) throw error;
    return (data ?? []) as { categories: string[] }[];
  },
  async journalForPersonalization(userId, since) {
    // Never select from journal_entries directly: unlocked entries, and only with personalization on.
    const { data, error } = await admin.rpc('personalization_journal', { p_user: userId, p_since: since });
    if (error) throw error;
    return (data ?? []) as { entry_date: string; body: string }[];
  },
  async recapFor(userId, weekStart) {
    const { data, error } = await admin.from('weekly_recaps').select(RECAP_COLUMNS).eq('user_id', userId).eq('week_start', weekStart).maybeSingle();
    if (error) throw error;
    return (data as RecapAi | null) ?? null;
  },
  async pastRecapVerses(userId) {
    const { data, error } = await admin.from('weekly_recaps').select('verse_category, verse_ref').eq('user_id', userId);
    if (error) throw error;
    return (data ?? []) as { verse_category: string; verse_ref: string }[];
  },
  async insertRecap(userId, row) {
    const { seen_pages: _seen, ...fields } = row;
    const { error } = await admin.from('weekly_recaps').insert({ ...fields, user_id: userId });
    if (error?.code === '23505') return false; // already written
    if (error) throw error;
    return true;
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
  return safely(cors, async () => handleWeeklyRecap(req, { store, ai: (await aiTurnedOff(admin)) ? null : ai, library: await servedLibrary(library, admin), dailyAiLimit: Number(env('AI_DAILY_LIMIT')) || 20 }, cors));
});
