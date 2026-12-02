/**
 * The daily-prayer request, start to finish. Kept free of Deno APIs so it can be tested;
 * supabase/functions/daily-prayer/index.ts wires it to the real database and Claude.
 *
 * POST { categories: string[], note?: string, date: "YYYY-MM-DD" }  (Authorization: Bearer <her session>)
 * ->   { status: "ok", prayer: {...} }   or   { status: "crisis" }
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { detectCrisis } from './crisis.ts';
import { generatePrayer, withTimeout, type AiDeps } from './generate.ts';
import { pickVerse, usableCategories, type Library, type Used } from './picker.ts';
import { lookup, type VerseMap } from './scripture.ts';
import { mayReceivePrayer } from './plans.ts';

export type AiKind = 'prayer' | 'check' | 'crisis' | 'themes';

export type Fallback = { category: string; ref: string; prayer: string; step: string };

export type PrayerRow = {
  id: string;
  prayer_date: string;
  categories: string[];
  verse_category: string;
  verse_ref: string;
  prayer: string;
  step: string;
  source: 'ai' | 'fallback';
  celebration: boolean;
  saved: boolean;
  rating: -1 | 1 | null;
  rating_note: string | null;
};

export type NewPrayer = Omit<PrayerRow, 'id' | 'saved' | 'rating' | 'rating_note'> & { user_id: string };

export type Store = {
  userFromToken(token: string): Promise<string | null>;
  findPrayer(userId: string, date: string): Promise<PrayerRow | null>;
  profile(userId: string): Promise<{ first_name: string | null; children_names: string[]; personalization_enabled: boolean } | null>;
  /**
   * Her recent UNLOCKED journal entries, and only if personalization is on. Backed by the
   * personalization_journal() database function, which enforces both rules itself.
   */
  journalForPersonalization(userId: string, since: string): Promise<string[]>;
  rememberCategories(userId: string, categories: string[]): Promise<void>;
  history(userId: string): Promise<Used[]>;
  aiCallsSince(userId: string, since: Date): Promise<number>;
  logAiCalls(userId: string, kinds: AiKind[]): Promise<void>;
  insertPrayer(row: NewPrayer): Promise<PrayerRow>;
  /** Her membership status (null if none) and how many daily prayers she has received. */
  membership(userId: string): Promise<{ status: string | null; prayersCount: number }>;
};

export type Deps = {
  store: Store;
  ai: (AiDeps & { crisis(note: string): Promise<boolean>; themes(entries: string[]): Promise<{ themes: string[]; crisis: boolean }> }) | null;
  library: Library;
  verses: VerseMap;
  fallbacks: Fallback[];
  now?: () => Date;
  random?: () => number;
  /** Max AI requests per user per rolling 24 hours (each prayer uses up to 5). */
  dailyAiLimit?: number;
  /** Overall time allowed for writing + reviewing before using a fallback. */
  aiBudgetMs?: number;
};

export type PrayerResponse = PrayerRow & { verse_text: string };

const json = (status: number, body: unknown, headers: Record<string, string>) =>
  new Response(JSON.stringify(body), { status, headers: { ...headers, 'Content-Type': 'application/json' } });

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Her local date must be within a day of the server's (time zones). */
function plausibleDate(date: string, now: Date): boolean {
  if (!DATE_RE.test(date)) return false;
  const t = Date.parse(`${date}T12:00:00Z`);
  return !Number.isNaN(t) && Math.abs(t - now.getTime()) <= 36 * 3600 * 1000;
}

export async function handleDailyPrayer(req: Request, deps: Deps, cors: Record<string, string> = {}): Promise<Response> {
  const now = deps.now ?? (() => new Date());
  const random = deps.random ?? Math.random;
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (req.method !== 'POST') return json(405, { error: 'method' }, cors);

  const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  const userId = token ? await deps.store.userFromToken(token) : null;
  if (!userId) return json(401, { error: 'signed out' }, cors);

  let body: { categories?: unknown; note?: unknown; date?: unknown };
  try {
    body = await req.json();
  } catch {
    return json(400, { error: 'body' }, cors);
  }
  const date = typeof body.date === 'string' ? body.date : '';
  if (!plausibleDate(date, now())) return json(400, { error: 'date' }, cors);
  const requested = Array.isArray(body.categories) ? body.categories.filter((c): c is string => typeof c === 'string').slice(0, 13) : [];
  const note = typeof body.note === 'string' ? body.note.trim().slice(0, 280) || null : null;

  const withText = (p: PrayerRow): PrayerResponse => ({ ...p, verse_text: lookup(p.verse_ref, deps.verses) });

  // Already prayed today: show the same prayer.
  const existing = await deps.store.findPrayer(userId, date);
  if (existing) return json(200, { status: 'ok', prayer: withText(existing) }, cors);

  // Crisis check on her words, before anything else happens. Her note is never stored.
  if (note && detectCrisis(note)) return json(200, { status: 'crisis' }, cors);

  // After her free prayers, a new prayer needs a membership (or trial).
  const m = await deps.store.membership(userId);
  if (!mayReceivePrayer(m.status, m.prayersCount)) return json(200, { status: 'paywall' }, cors);

  const used: AiKind[] = [];
  const since = new Date(now().getTime() - 24 * 3600 * 1000);
  const aiAllowed = deps.ai !== null && (await deps.store.aiCallsSince(userId, since)) < (deps.dailyAiLimit ?? 20);

  const categories = usableCategories(requested, deps.library);
  await deps.store.rememberCategories(userId, requested.filter((c) => deps.library.categories[c]));
  const profile = await deps.store.profile(userId);

  // Personalization (only if she turned it on): her recent UNLOCKED entries, checked for crisis signs.
  let entries: string[] = [];
  if (profile?.personalization_enabled) {
    const sinceDay = new Date(now().getTime() - 7 * 24 * 3600 * 1000).toISOString().slice(0, 10);
    entries = await deps.store.journalForPersonalization(userId, sinceDay);
    if (entries.some((e) => detectCrisis(e))) return json(200, { status: 'crisis' }, cors);
  }

  // The AI crisis screen of her note and the journal theme summary run at the same time.
  let themes: string[] = [];
  if (aiAllowed && deps.ai) {
    const ai = deps.ai;
    const screenNote = note
      ? (used.push('crisis'), withTimeout(ai.crisis(note), 8000, 'crisis screen').catch(() => false)) // unavailable: pattern check already ran
      : Promise.resolve(false);
    const readThemes = entries.length
      ? (used.push('themes'), withTimeout(ai.themes(entries), 8000, 'themes').catch(() => ({ themes: [] as string[], crisis: false })))
      : Promise.resolve({ themes: [] as string[], crisis: false });
    const [noteCrisis, t] = await Promise.all([screenNote, readThemes]);
    if (noteCrisis || t.crisis) {
      await deps.store.logAiCalls(userId, used);
      return json(200, { status: 'crisis' }, cors);
    }
    themes = t.themes;
  }

  const pick = pickVerse(categories, deps.library, await deps.store.history(userId), random);

  let row: NewPrayer | null = null;
  if (aiAllowed && deps.ai) {
    const ai = deps.ai;
    const counted: AiDeps = {
      write: (i) => (used.push('prayer'), ai.write(i)),
      review: (i, d) => (used.push('check'), ai.review(i, d)),
    };
    const input = {
      firstName: profile?.first_name ?? '',
      childrenNames: profile?.children_names ?? [],
      categoryLabels: categories.map((c) => deps.library.categories[c].label),
      note,
      verseRef: pick.ref,
      verseText: lookup(pick.ref, deps.verses),
      celebration: pick.celebration,
      themes,
    };
    const outcome = await withTimeout(generatePrayer(input, counted), deps.aiBudgetMs ?? 25000, 'prayer').catch(() => null);
    if (outcome?.source === 'ai') {
      row = {
        user_id: userId,
        prayer_date: date,
        categories,
        verse_category: pick.category,
        verse_ref: pick.ref,
        prayer: outcome.draft.prayer,
        step: outcome.draft.step,
        source: 'ai',
        celebration: pick.celebration,
      };
    }
  }
  if (used.length) await deps.store.logAiCalls(userId, used);

  if (!row) {
    // Pre-written prayer for the chosen category; prefer one whose verse she hasn't had lately.
    const options = deps.fallbacks.filter((f) => f.category === pick.category);
    const f = options[Math.floor(random() * options.length)] ?? deps.fallbacks[0];
    row = {
      user_id: userId,
      prayer_date: date,
      categories,
      verse_category: f.category,
      verse_ref: f.ref,
      prayer: f.prayer,
      step: f.step,
      source: 'fallback',
      celebration: pick.celebration,
    };
  }

  const saved = await deps.store.insertPrayer(row);
  return json(200, { status: 'ok', prayer: withText(saved) }, cors);
}

/**
 * Runs a handler so that any unexpected error still returns a proper JSON response with CORS
 * headers (otherwise the browser reports only a vague network error). Logs the error's name and
 * message only: never request bodies, notes or journal text.
 */
export async function safely(cors: Record<string, string>, run: () => Promise<Response>): Promise<Response> {
  try {
    return await run();
  } catch (e) {
    const err = e as { name?: string; message?: string; code?: string };
    console.error('daily-prayer failed:', err?.name ?? 'Error', err?.code ?? '', String(err?.message ?? e).slice(0, 300));
    return json(500, { error: 'server', code: err?.code ?? err?.name ?? 'Error' }, cors);
  }
}

const COLUMNS = 'id, prayer_date, categories, verse_category, verse_ref, prayer, step, source, celebration, saved, rating, rating_note';

/** The real Store, using a Supabase client with the service role (server only). */
export function supabaseStore(admin: SupabaseClient): Store {
  return {
    async userFromToken(token) {
      const { data, error } = await admin.auth.getUser(token);
      return error || !data.user ? null : data.user.id;
    },
    async findPrayer(userId, date) {
      const { data, error } = await admin.from('prayers').select(COLUMNS).eq('user_id', userId).eq('prayer_date', date).maybeSingle();
      if (error) throw error;
      return data as PrayerRow | null;
    },
    async profile(userId) {
      const { data, error } = await admin
        .from('profiles')
        .select('first_name, children_names, personalization_enabled')
        .eq('id', userId)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    async journalForPersonalization(userId, since) {
      // Never select from journal_entries directly: this function excludes locked entries
      // and returns nothing unless personalization is on.
      const { data, error } = await admin.rpc('personalization_journal', { p_user: userId, p_since: since });
      if (error) throw error;
      return ((data ?? []) as { body: string }[]).map((r) => r.body);
    },
    async rememberCategories(userId, categories) {
      if (!categories.length) return;
      const { error } = await admin.from('profiles').update({ heart_categories: categories }).eq('id', userId);
      if (error) throw error;
    },
    async history(userId) {
      const { data, error } = await admin.from('prayers').select('verse_category, verse_ref').eq('user_id', userId);
      if (error) throw error;
      return (data ?? []) as Used[];
    },
    async aiCallsSince(userId, since) {
      const { count, error } = await admin
        .from('ai_calls')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userId)
        .gte('created_at', since.toISOString());
      if (error) throw error;
      return count ?? 0;
    },
    async logAiCalls(userId, kinds) {
      const { error } = await admin.from('ai_calls').insert(kinds.map((kind) => ({ user_id: userId, kind })));
      if (error) throw error;
    },
    async membership(userId) {
      const sub = await admin.from('subscriptions').select('status').eq('user_id', userId).maybeSingle();
      if (sub.error) throw sub.error;
      const { count, error } = await admin.from('prayers').select('id', { count: 'exact', head: true }).eq('user_id', userId);
      if (error) throw error;
      return { status: (sub.data?.status as string | undefined) ?? null, prayersCount: count ?? 0 };
    },
    async insertPrayer(row) {
      const { data, error } = await admin.from('prayers').insert(row).select(COLUMNS).single();
      if (!error) return data as PrayerRow;
      // Two taps at once: the other request already created today's prayer.
      if (error.code === '23505') {
        const again = await admin.from('prayers').select(COLUMNS).eq('user_id', row.user_id).eq('prayer_date', row.prayer_date).single();
        if (again.error) throw again.error;
        return again.data as PrayerRow;
      }
      throw error;
    },
  };
}
