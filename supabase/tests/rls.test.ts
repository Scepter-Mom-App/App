// Row Level Security tests: the privacy promises, checked against a real database.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import pg from 'pg';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CATEGORIES } from '../../src/data/categories';
import { onboardingRow } from '../../src/lib/profile';
import { DATABASE_URL, asServer, asUser, createUser, giveConsent, resetDatabase } from './db';

const A = '00000000-0000-4000-8000-00000000000a';
const B = '00000000-0000-4000-8000-00000000000b';

const run = DATABASE_URL ? describe : describe.skip;

run('database privacy (RLS)', () => {
  const client = new pg.Client({ connectionString: DATABASE_URL });

  beforeAll(async () => {
    await client.connect();
  });
  afterAll(async () => {
    await client.end();
  });
  beforeEach(async () => {
    await resetDatabase(client);
    await createUser(client, A, 'a@example.com');
    await createUser(client, B, 'b@example.com');
  });

  it('every table in the public schema has RLS switched on', async () => {
    const { rows } = await client.query(`
      select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity`);
    expect(rows).toEqual([]);
  });

  it('creates a profile automatically on sign-up, with personalization off', async () => {
    const { rows } = await client.query('select id, personalization_enabled, onboarded_at from public.profiles order by id');
    expect(rows).toEqual([
      { id: A, personalization_enabled: false, onboarded_at: null },
      { id: B, personalization_enabled: false, onboarded_at: null },
    ]);
  });

  it('a user sees only her own profile', async () => {
    const rows = await asUser(client, A, async () => (await client.query('select id from public.profiles')).rows);
    expect(rows).toEqual([{ id: A }]);
  });

  it('a user cannot read another user by asking for her id', async () => {
    const rows = await asUser(client, A, async () => (await client.query('select * from public.profiles where id = $1', [B])).rows);
    expect(rows).toEqual([]);
  });

  it('a signed-out visitor cannot read profiles at all', async () => {
    await expect(asUser(client, null, () => client.query('select * from public.profiles'))).rejects.toThrow(/permission denied/);
  });

  it('a user can update her own profile', async () => {
    const result = await asUser(client, A, async () => {
      await client.query(
        "update public.profiles set first_name = 'Ruth', heart_categories = '{exhaustion,gratitude}', children_names = '{Eli}', reminder_time = '06:15', timezone = 'America/Chicago', onboarded_at = now() where id = $1",
        [A],
      );
      return (await client.query('select first_name, heart_categories, children_names from public.profiles')).rows[0];
    });
    expect(result).toEqual({ first_name: 'Ruth', heart_categories: ['exhaustion', 'gratitude'], children_names: ['Eli'] });
  });

  // Regression (2026-12-01): onboarding used an upsert, which rewrites the id and was refused.
  it('the exact update the app sends at the end of onboarding is allowed', async () => {
    const row = onboardingRow({
      first_name: 'Ruth',
      heart_categories: ['exhaustion', 'win'],
      children_names: ['Eli'],
      reminder_time: '06:30',
      timezone: 'America/Chicago',
      personalization_enabled: true,
    });
    const cols = Object.keys(row);
    const sets = cols.map((c, i) => c + ' = $' + (i + 1)).join(', ');
    const sql = 'update public.profiles set ' + sets + ' where id = $' + (cols.length + 1) + ' returning first_name, personalization_enabled';
    const saved = await asUser(client, A, async () => (await client.query(sql, [...Object.values(row), A])).rows);
    expect(saved).toEqual([{ first_name: 'Ruth', personalization_enabled: true }]);
  });

  it('an upsert that rewrites the id is refused (why the app uses update)', async () => {
    const sql =
      "insert into public.profiles (id, first_name) values ($1, 'Ruth') on conflict (id) do update set id = excluded.id, first_name = excluded.first_name";
    await expect(asUser(client, A, () => client.query(sql, [A]))).rejects.toThrow(/permission denied/);
  });

  it("a user cannot change someone else's profile", async () => {
    const count = await asUser(client, A, async () => (await client.query("update public.profiles set first_name = 'X' where id = $1", [B])).rowCount);
    expect(count).toBe(0);
    const { rows } = await client.query('select first_name from public.profiles where id = $1', [B]);
    expect(rows[0].first_name).toBeNull();
  });

  it('a user cannot move her row to another id or rewrite created_at', async () => {
    await expect(asUser(client, A, () => client.query('update public.profiles set id = $1 where id = $2', [B, A]))).rejects.toThrow(/permission denied/);
    await expect(asUser(client, A, () => client.query("update public.profiles set created_at = '2000-01-01' where id = $1", [A]))).rejects.toThrow(/permission denied/);
  });

  it('a user cannot create a profile for someone else', async () => {
    const C = '00000000-0000-4000-8000-00000000000c';
    await createUser(client, C, 'c@example.com');
    await client.query('delete from public.profiles where id = $1', [C]);
    await expect(asUser(client, A, () => client.query('insert into public.profiles (id) values ($1)', [C]))).rejects.toThrow(/row-level security/);
  });

  it('a user cannot delete profiles directly', async () => {
    await expect(asUser(client, A, () => client.query('delete from public.profiles where id = $1', [A]))).rejects.toThrow(/permission denied/);
  });

  it('rejects heart categories that do not exist', async () => {
    await expect(asUser(client, A, () => client.query("update public.profiles set heart_categories = '{lottery}' where id = $1", [A]))).rejects.toThrow(/check constraint/);
  });

  it('deleting the account removes the profile too', async () => {
    await client.query('delete from auth.users where id = $1', [A]);
    const { rows } = await client.query('select id from public.profiles');
    expect(rows).toEqual([{ id: B }]);
  });
});

run('database privacy: prayers and AI usage', () => {
  const client = new pg.Client({ connectionString: DATABASE_URL });
  const insertPrayer = (userId: string, date = '2026-12-02') =>
    client.query(
      `insert into public.prayers (user_id, prayer_date, categories, verse_category, verse_ref, prayer, step, source)
       values ($1, $2, '{exhaustion}', 'exhaustion', 'Psalm 4:8', $3, 'Drink a glass of water.', 'ai') returning id`,
      [userId, date, 'Lord, ' + 'thank you for this day. '.repeat(6) + 'Amen.'],
    );

  beforeAll(async () => {
    await client.connect();
  });
  afterAll(async () => {
    await client.end();
  });
  beforeEach(async () => {
    await resetDatabase(client);
    await createUser(client, A, 'a@example.com');
    await createUser(client, B, 'b@example.com');
    await insertPrayer(A);
    await insertPrayer(B);
  });

  it('a user reads only her own prayers', async () => {
    const rows = await asUser(client, A, async () => (await client.query('select user_id from public.prayers')).rows);
    expect(rows).toEqual([{ user_id: A }]);
  });

  it('a signed-out visitor cannot read prayers', async () => {
    await expect(asUser(client, null, () => client.query('select * from public.prayers'))).rejects.toThrow(/permission denied/);
  });

  it('a user can save and rate her own prayer', async () => {
    const row = await asUser(client, A, async () =>
      (await client.query("update public.prayers set saved = true, rating = 1, rating_note = 'Lovely' returning saved, rating, rating_note")).rows,
    );
    expect(row).toEqual([{ saved: true, rating: 1, rating_note: 'Lovely' }]);
  });

  it("a user cannot save or rate someone else's prayer", async () => {
    const n = await asUser(client, A, async () => (await client.query('update public.prayers set saved = true where user_id = $1', [B])).rowCount);
    expect(n).toBe(0);
  });

  it('a user cannot rewrite the prayer text, verse or owner', async () => {
    await expect(asUser(client, A, () => client.query("update public.prayers set prayer = 'x'"))).rejects.toThrow(/permission denied/);
    await expect(asUser(client, A, () => client.query("update public.prayers set verse_ref = 'John 3:16'"))).rejects.toThrow(/permission denied/);
    await expect(asUser(client, A, () => client.query('update public.prayers set user_id = $1', [B]))).rejects.toThrow(/permission denied/);
  });

  it('a user cannot create or delete prayers directly (only the server can)', async () => {
    await expect(asUser(client, A, () => insertPrayer(A, '2026-12-03'))).rejects.toThrow(/permission denied/);
    await expect(asUser(client, A, () => client.query('delete from public.prayers'))).rejects.toThrow(/permission denied/);
  });

  it('only one prayer per user per day', async () => {
    await expect(insertPrayer(A)).rejects.toThrow(/duplicate key/);
  });

  it('ratings are only thumbs up or down', async () => {
    await expect(asUser(client, A, () => client.query('update public.prayers set rating = 5'))).rejects.toThrow(/check constraint/);
  });

  it('AI usage records are invisible to users', async () => {
    await client.query("insert into public.ai_calls (user_id, kind) values ($1, 'prayer')", [A]);
    await expect(asUser(client, A, () => client.query('select * from public.ai_calls'))).rejects.toThrow(/permission denied/);
    await expect(asUser(client, A, () => client.query("insert into public.ai_calls (user_id, kind) values ($1, 'prayer')", [A]))).rejects.toThrow(
      /permission denied/,
    );
  });

  it('deleting an account removes her prayers and usage records', async () => {
    await client.query("insert into public.ai_calls (user_id, kind) values ($1, 'prayer')", [A]);
    await client.query('delete from auth.users where id = $1', [A]);
    expect((await client.query('select count(*)::int as n from public.prayers where user_id = $1', [A])).rows[0].n).toBe(0);
    expect((await client.query('select count(*)::int as n from public.ai_calls where user_id = $1', [A])).rows[0].n).toBe(0);
  });
});

run('database privacy: journal', () => {
  const client = new pg.Client({ connectionString: DATABASE_URL });
  const write = (userId: string, date: string, body: string, locked = false) =>
    client.query('insert into public.journal_entries (user_id, entry_date, body, locked) values ($1, $2, $3, $4) returning id', [userId, date, body, locked]);
  const setPersonalization = (userId: string, on: boolean) =>
    client.query('update public.profiles set personalization_enabled = $2 where id = $1', [userId, on]);
  const serverRead = async (userId: string) => {
    await client.query('begin');
    try {
      await client.query('set local role service_role');
      return (await client.query("select body from public.personalization_journal($1, '2026-01-01') order by body", [userId])).rows.map((r) => r.body);
    } finally {
      await client.query('rollback');
    }
  };

  beforeAll(async () => {
    await client.connect();
  });
  afterAll(async () => {
    await client.end();
  });
  beforeEach(async () => {
    await resetDatabase(client);
    await createUser(client, A, 'a@example.com');
    await createUser(client, B, 'b@example.com');
    await giveConsent(client, A, B);
    // Writing in the journal needs membership (Barbara, 2026-12-02).
    await client.query("insert into public.subscriptions (user_id, status, plan) values ($1, 'active', 'yearly'), ($2, 'active', 'yearly')", [A, B]);
    await write(A, '2026-12-01', 'A open entry');
    await write(A, '2026-12-02', 'A locked secret', true);
    await write(B, '2026-12-01', 'B entry');
  });

  it('a user reads only her own entries', async () => {
    const rows = await asUser(client, A, async () => (await client.query('select body from public.journal_entries order by body')).rows);
    expect(rows.map((r) => r.body)).toEqual(['A locked secret', 'A open entry']);
  });

  it('a signed-out visitor cannot read the journal', async () => {
    await expect(asUser(client, null, () => client.query('select * from public.journal_entries'))).rejects.toThrow(/permission denied/);
  });

  it("a user cannot read, edit or delete someone else's entry", async () => {
    await asUser(client, A, async () => {
      expect((await client.query('select * from public.journal_entries where user_id = $1', [B])).rows).toEqual([]);
      expect((await client.query("update public.journal_entries set body = 'x' where user_id = $1", [B])).rowCount).toBe(0);
      expect((await client.query('delete from public.journal_entries where user_id = $1', [B])).rowCount).toBe(0);
    });
    expect((await client.query('select body from public.journal_entries where user_id = $1', [B])).rows[0].body).toBe('B entry');
  });

  it('a user cannot write an entry into someone else’s journal', async () => {
    await expect(asUser(client, A, () => write(B, '2026-12-05', 'sneaky'))).rejects.toThrow(/row-level security/);
  });

  it('a user can write, edit, lock, highlight, mark answered and delete her own entries', async () => {
    await asUser(client, A, async () => {
      await write(A, '2026-12-03', 'New entry');
      const r = await client.query(
        `update public.journal_entries set body = 'Edited', locked = true, highlights = '[[0,6]]', answered_at = now(), answered_note = 'He provided'
         where entry_date = '2026-12-03' returning body, locked, highlights, answered_note`,
      );
      expect(r.rows[0]).toEqual({ body: 'Edited', locked: true, highlights: [[0, 6]], answered_note: 'He provided' });
      expect((await client.query("delete from public.journal_entries where entry_date = '2026-12-03'")).rowCount).toBe(1);
    });
  });

  it('a user cannot move an entry to another person', async () => {
    await expect(asUser(client, A, () => client.query('update public.journal_entries set user_id = $1', [B]))).rejects.toThrow(/permission denied/);
  });

  it('personalization reads nothing at all while personalization is off', async () => {
    await setPersonalization(A, false);
    expect(await serverRead(A)).toEqual([]);
  });

  it('personalization never returns a locked entry', async () => {
    await setPersonalization(A, true);
    expect(await serverRead(A)).toEqual(['A open entry']);
  });

  it('only the server can use the personalization door; users and visitors cannot', async () => {
    await expect(asUser(client, A, () => client.query("select * from public.personalization_journal($1, '2026-01-01')", [A]))).rejects.toThrow(/permission denied/);
    await expect(asUser(client, null, () => client.query("select * from public.personalization_journal($1, '2026-01-01')", [A]))).rejects.toThrow(/permission denied/);
  });

  it('a user can mark her own daily prayer answered, but not someone else’s', async () => {
    for (const u of [A, B]) {
      await client.query(
        `insert into public.prayers (user_id, prayer_date, verse_category, verse_ref, prayer, step, source)
         values ($1, '2026-12-03', 'rest', 'Psalm 4:8', $2, 'Rest a moment.', 'ai')`,
        [u, 'Lord, ' + 'thank you. '.repeat(10) + 'Amen.'],
      );
    }
    const mine = await asUser(client, A, async () =>
      (await client.query("update public.prayers set answered_at = now(), answered_note = 'Got the job' where prayer_date = '2026-12-03' returning user_id, answered_note")).rows,
    );
    expect(mine).toEqual([{ user_id: A, answered_note: 'Got the job' }]);
    const theirs = await asUser(client, A, async () => (await client.query('update public.prayers set answered_at = now() where user_id = $1', [B])).rowCount);
    expect(theirs).toBe(0);
  });

  it('a user can highlight her saved prayers but still not rewrite them', async () => {
    await client.query(
      `insert into public.prayers (user_id, prayer_date, verse_category, verse_ref, prayer, step, source)
       values ($1, '2026-12-02', 'rest', 'Psalm 4:8', $2, 'Rest a moment.', 'ai')`,
      [A, 'Lord, ' + 'thank you. '.repeat(10) + 'Amen.'],
    );
    const r = await asUser(client, A, async () => (await client.query(`update public.prayers set highlights = '[[0,5]]' returning highlights`)).rows);
    expect(r).toEqual([{ highlights: [[0, 5]] }]);
    await expect(asUser(client, A, () => client.query("update public.prayers set prayer = 'x'"))).rejects.toThrow(/permission denied/);
  });

  it('deleting her account deletes her journal', async () => {
    await client.query('delete from auth.users where id = $1', [A]);
    expect((await client.query('select count(*)::int as n from public.journal_entries where user_id = $1', [A])).rows[0].n).toBe(0);
  });
});

run('server permissions (what the daily-prayer function does)', () => {
  const client = new pg.Client({ connectionString: DATABASE_URL });
  beforeAll(async () => {
    await client.connect();
  });
  afterAll(async () => {
    await client.end();
  });
  beforeEach(async () => {
    await resetDatabase(client);
    await createUser(client, A, 'a@example.com');
    await client.query("insert into public.journal_entries (user_id, entry_date, body) values ($1, '2026-12-01', 'private words')", [A]);
  });

  // Regression (2026-12-01): newer Supabase projects grant service_role nothing by default; the
  // function was refused with 42501 on its first query.
  it('can do every step of making a prayer', async () => {
    await asServer(client, async () => {
      await client.query('select first_name, children_names, personalization_enabled from public.profiles where id = $1', [A]);
      await client.query("update public.profiles set heart_categories = '{fear}' where id = $1", [A]);
      await client.query('select verse_category, verse_ref from public.prayers where user_id = $1', [A]);
      await client.query("select count(*) from public.ai_calls where user_id = $1 and created_at >= now() - interval '1 day'", [A]);
      await client.query("insert into public.ai_calls (user_id, kind) values ($1, 'prayer'), ($1, 'check'), ($1, 'themes')", [A]);
      const r = await client.query(
        `insert into public.prayers (user_id, prayer_date, categories, verse_category, verse_ref, prayer, step, source, celebration, safety_level)
         values ($1, '2026-12-01', '{fear}', 'fear', 'Psalm 56:3-4', $2, 'Breathe slowly.', 'ai', false, 1)
         returning id, prayer_date, saved, rating, highlights, answered_at, safety_level`,
        [A, 'Lord, ' + 'you are near. '.repeat(10) + 'Amen.'],
      );
      expect(r.rowCount).toBe(1);
      await client.query("select * from public.personalization_journal($1, '2026-01-01')", [A]);
      // Membership check before a new prayer, and the Stripe webhook / billing writes.
      await client.query('select status from public.subscriptions where user_id = $1', [A]);
      await client.query('select count(id) from public.prayers where user_id = $1', [A]);
      await client.query(
        `insert into public.subscriptions (user_id, stripe_customer_id, stripe_subscription_id, plan, status, trial_end, current_period_end, cancel_at_period_end, had_trial)
         values ($1, 'cus_1', 'sub_1', 'yearly', 'trialing', now() + interval '7 days', now() + interval '7 days', false, true)
         on conflict (user_id) do update set status = excluded.status, plan = excluded.plan, had_trial = excluded.had_trial`,
        [A],
      );
    });
  });

  it('a user can read her own membership but never change it', async () => {
    await client.query("insert into public.subscriptions (user_id, status, plan) values ($1, 'active', 'yearly')", [A]);
    await createUser(client, B, 'b@example.com');
    await client.query("insert into public.subscriptions (user_id, status, plan) values ($1, 'active', 'monthly')", [B]);
    const rows = await asUser(client, A, async () => (await client.query('select user_id, status from public.subscriptions')).rows);
    expect(rows).toEqual([{ user_id: A, status: 'active' }]);
    await expect(asUser(client, A, () => client.query("update public.subscriptions set status = 'active' where user_id = $1", [A]))).rejects.toThrow(/permission denied/);
    await expect(asUser(client, A, () => client.query("insert into public.subscriptions (user_id, status) values ($1, 'active')", [A]))).rejects.toThrow(/permission denied/);
    await expect(asUser(client, null, () => client.query('select * from public.subscriptions'))).rejects.toThrow(/permission denied/);
  });

  it('cannot read journal entries directly (only through the personalization function)', async () => {
    await expect(asServer(client, () => client.query('select body from public.journal_entries'))).rejects.toThrow(/permission denied/);
  });
});

run('membership rules: journal and founding offer', () => {
  const client = new pg.Client({ connectionString: DATABASE_URL });
  const write = (date: string) =>
    client.query("insert into public.journal_entries (user_id, entry_date, body) values ($1, $2, 'words')", [A, date]);
  const setStatus = (status: string, plan = 'yearly') =>
    client.query(
      `insert into public.subscriptions (user_id, status, plan) values ($1, $2, $3)
       on conflict (user_id) do update set status = excluded.status, plan = excluded.plan`,
      [A, status, plan],
    );

  beforeAll(async () => {
    await client.connect();
  });
  afterAll(async () => {
    await client.end();
  });
  beforeEach(async () => {
    await resetDatabase(client);
    await createUser(client, A, 'a@example.com');
    await giveConsent(client, A);
  });

  it('a new mom who is not a member cannot write in the journal', async () => {
    await expect(asUser(client, A, () => write('2026-12-02'))).rejects.toThrow(/row-level security/);
  });

  it.each(['trialing', 'active', 'past_due'])('a %s member can write and edit', async (status) => {
    await setStatus(status);
    await asUser(client, A, async () => {
      await write('2026-12-02');
      const r = await client.query("update public.journal_entries set body = 'edited', locked = true returning body");
      expect(r.rows).toEqual([{ body: 'edited' }]);
    });
  });

  it('after membership ends she can read and delete, but not write or change', async () => {
    await setStatus('active');
    await asUser(client, A, () => write('2026-12-01'));
    await client.query('begin'); // keep the entry: write it for real
    await client.query("insert into public.journal_entries (user_id, entry_date, body) values ($1, '2026-11-30', 'kept')", [A]);
    await client.query('commit');
    await setStatus('canceled');
    await asUser(client, A, async () => {
      expect((await client.query('select body from public.journal_entries')).rows).toEqual([{ body: 'kept' }]);
      expect((await client.query("update public.journal_entries set body = 'changed'")).rowCount).toBe(0);
      expect((await client.query('delete from public.journal_entries')).rowCount).toBe(1);
    });
    await expect(asUser(client, A, () => write('2026-12-03'))).rejects.toThrow(/row-level security/);
  });

  it('founding places close after 500 paid founding members (cancellations do not reopen them)', async () => {
    const left = async () => (await client.query('select public.founding_spots_left() as n')).rows[0].n;
    expect(await left()).toBe(500);
    await client.query(`
      insert into auth.users (id, email)
      select gen_random_uuid(), 'f' || g || '@example.com' from generate_series(1, 500) g`);
    await client.query(`
      insert into public.subscriptions (user_id, status, plan, paid_at)
      select id, case when random() < 0.2 then 'canceled' else 'active' end, 'founding', now() -- paid, some cancelled since
      from auth.users where email like 'f%@example.com'`);
    expect(await left()).toBe(0);
    // Anyone may ask how many remain (used by the membership page), even signed out.
    await asUser(client, null, async () => expect((await client.query('select public.founding_spots_left() as n')).rows[0].n).toBe(0));
  });
});

describe('database and app agree', () => {
  it('the allowed heart categories match src/data/categories.ts', () => {
    const sql = readFileSync(join(import.meta.dirname, '..', 'migrations', '20261201000000_profiles.sql'), 'utf8');
    const block = sql.match(/heart_categories <@ array\[([\s\S]*?)\]/)![1];
    const ids = [...block.matchAll(/'([^']+)'/g)].map((m) => m[1]);
    expect(ids.sort()).toEqual(CATEGORIES.map((c) => c.id).sort());
  });
});

run('the safety-only check (SAFETY AND LEGAL 1)', () => {
  const client = new pg.Client({ connectionString: DATABASE_URL });
  beforeAll(async () => {
    await client.connect();
  });
  afterAll(async () => {
    await client.end();
  });
  beforeEach(async () => {
    await resetDatabase(client);
    await createUser(client, A, 'a@example.com');
    await createUser(client, B, 'b@example.com');
    await giveConsent(client, A, B);
    await client.query("insert into public.subscriptions (user_id, status, plan) values ($1, 'active', 'yearly'), ($2, 'active', 'yearly')", [A, B]);
  });

  it('she can store the level on her own entries (new and locked ones too), never on someone else’s', async () => {
    await client.query("insert into public.journal_entries (user_id, entry_date, body) values ($1, '2026-12-01', 'B words')", [B]);
    await asUser(client, A, async () => {
      await client.query("insert into public.journal_entries (user_id, entry_date, body, locked, safety_level) values ($1, '2026-12-01', 'words', true, 2)", [A]);
      const r = await client.query("update public.journal_entries set safety_level = 1 where entry_date = '2026-12-01' returning user_id, safety_level");
      expect(r.rows).toEqual([{ user_id: A, safety_level: 1 }]);
    });
  });

  it('only levels 0, 1 and 2 exist', async () => {
    await expect(
      asUser(client, A, () => client.query("insert into public.journal_entries (user_id, entry_date, body, safety_level) values ($1, '2026-12-01', 'x', 3)", [A])),
    ).rejects.toThrow(/check constraint/);
  });

  it('the AI usage log no longer records safety checks', async () => {
    await expect(client.query("insert into public.ai_calls (user_id, kind) values ($1, 'crisis')", [A])).rejects.toThrow(/check constraint/);
  });

  it('counts support screens anonymously: no user id, no text, and nobody can read the count', async () => {
    await asUser(client, A, () => client.query('select public.record_support_shown()')); // allowed (rolled back by the helper)
    await client.query('select public.record_support_shown()');
    await client.query('select public.record_support_shown()');
    const cols = (await client.query("select column_name from information_schema.columns where table_schema = 'public' and table_name = 'support_screen_counts' order by 1")).rows.map((r) => r.column_name);
    expect(cols).toEqual(['month', 'shown']);
    const rows = (await client.query('select shown from public.support_screen_counts')).rows;
    expect(rows).toEqual([{ shown: 2 }]);
    await expect(asUser(client, A, () => client.query('select * from public.support_screen_counts'))).rejects.toThrow(/permission denied/);
    await expect(asUser(client, A, () => client.query('update public.support_screen_counts set shown = 0'))).rejects.toThrow(/permission denied/);
    await expect(asServer(client, () => client.query('select * from public.support_screen_counts'))).rejects.toThrow(/permission denied/);
    await expect(asUser(client, null, () => client.query('select public.record_support_shown()'))).rejects.toThrow(/permission denied/);
  });
});

run('18+ and health data consent (SAFETY AND LEGAL 2 and 3)', () => {
  const client = new pg.Client({ connectionString: DATABASE_URL });
  const write = () => client.query("insert into public.journal_entries (user_id, entry_date, body) values ($1, '2026-12-02', 'words')", [A]);
  beforeAll(async () => {
    await client.connect();
  });
  afterAll(async () => {
    await client.end();
  });
  beforeEach(async () => {
    await resetDatabase(client);
    await createUser(client, A, 'a@example.com');
    await client.query("insert into public.subscriptions (user_id, status, plan) values ($1, 'active', 'yearly')", [A]);
  });

  it('a member without consent cannot write in the journal', async () => {
    await expect(asUser(client, A, write)).rejects.toThrow(/row-level security/);
  });

  it('she can record her consent (date and version) and her age, then write', async () => {
    await asUser(client, A, async () => {
      await client.query("update public.profiles set health_consent_at = now(), health_consent_version = 'health-2026-12-02', age_confirmed_at = now() where id = $1", [A]);
      await write();
    });
  });

  it('a consent date always comes with its version', async () => {
    await expect(asUser(client, A, () => client.query('update public.profiles set health_consent_at = now() where id = $1', [A]))).rejects.toThrow(/profiles_consent_pair/);
  });

  it('after withdrawing she can still read and delete her entries, but not write or change them', async () => {
    await giveConsent(client, A);
    await write();
    await asUser(client, A, async () => {
      await client.query('update public.profiles set health_consent_at = null, health_consent_version = null where id = $1', [A]);
      expect((await client.query('select body from public.journal_entries')).rows).toEqual([{ body: 'words' }]);
      expect((await client.query("update public.journal_entries set body = 'x'")).rowCount).toBe(0);
      expect((await client.query('delete from public.journal_entries')).rowCount).toBe(1);
    });
  });

  it('the server can check her consent before using her words', async () => {
    await giveConsent(client, A);
    const r = await asServer(client, () => client.query('select public.has_health_consent($1) as ok', [A]));
    expect(r.rows[0].ok).toBe(true);
  });
});

run('the journal in four movements: several entries a day, words and prayer requests', () => {
  const client = new pg.Client({ connectionString: DATABASE_URL });
  const entry = async (uid: string, body: string) =>
    (
      await client.query(
        `insert into public.journal_entries (user_id, entry_date, body, mode, kind, linger_word, categories, sections)
         values ($1, '2026-12-02', $2, 'today', 'ask', 'trust', '{fear}', $3) returning id`,
        [uid, body, JSON.stringify([{ key: 'come', prompt: 'How are you, honestly?', length: body.length }])],
      )
    ).rows[0].id as string;

  beforeAll(async () => {
    await client.connect();
  });
  afterAll(async () => {
    await client.end();
  });
  beforeEach(async () => {
    await resetDatabase(client);
    await createUser(client, A, 'a@example.com');
    await createUser(client, B, 'b@example.com');
    await giveConsent(client, A, B);
    await client.query("insert into public.subscriptions (user_id, status, plan) values ($1, 'active', 'yearly'), ($2, 'active', 'yearly')", [A, B]);
  });

  it('she can write more than one entry on the same day, with its movements', async () => {
    await asUser(client, A, async () => {
      await entry(A, 'Morning.');
      await entry(A, 'Evening.');
      const r = await client.query("select body, mode, linger_word, sections->0->>'key' as first from public.journal_entries order by created_at, body");
      expect(r.rows).toHaveLength(2);
      expect(r.rows[0]).toMatchObject({ mode: 'today', linger_word: 'trust', first: 'come' });
    });
  });

  it('she saves her words and prayer requests, and reads only her own', async () => {
    // B's rows (written directly: asUser rolls back).
    const bId = (await client.query("insert into public.journal_entries (user_id, entry_date, body) values ($1, '2026-12-02', 'B kept') returning id", [B])).rows[0].id;
    await client.query("insert into public.highlighted_words (user_id, entry_id, word, verse_ref) values ($1, $2, 'peace', 'John 14:27')", [B, bId]);
    await client.query("insert into public.prayer_requests (user_id, entry_id, body) values ($1, $2, 'B request')", [B, bId]);

    await asUser(client, A, async () => {
      const id = await entry(A, 'A entry');
      await client.query("insert into public.highlighted_words (user_id, entry_id, word, verse_ref) values ($1, $2, 'trust', 'Psalm 56:3-4')", [A, id]);
      await client.query("insert into public.prayer_requests (user_id, entry_id, body) values ($1, $2, 'A steady job')", [A, id]);
      expect((await client.query('select word from public.highlighted_words')).rows).toEqual([{ word: 'trust' }]);
      expect((await client.query('select body from public.prayer_requests')).rows).toEqual([{ body: 'A steady job' }]);
      const r = await client.query("update public.prayer_requests set answered_at = now(), answered_note = 'Hired' returning answered_note");
      expect(r.rows).toEqual([{ answered_note: 'Hired' }]);
      // Nothing of B's can be changed or removed.
      expect((await client.query("update public.prayer_requests set body = 'x' where body = 'B request'")).rowCount).toBe(0);
      expect((await client.query("delete from public.highlighted_words where word = 'peace'")).rowCount).toBe(0);
    });
  });

  it('she cannot attach a word or request to someone else’s entry, or save them for someone else', async () => {
    const bId = (await client.query("insert into public.journal_entries (user_id, entry_date, body) values ($1, '2026-12-02', 'B') returning id", [B])).rows[0].id;
    await expect(
      asUser(client, A, () => client.query("insert into public.highlighted_words (user_id, entry_id, word, verse_ref) values ($1, $2, 'w', 'John 1:1')", [A, bId])),
    ).rejects.toThrow(/row-level security/);
    await expect(asUser(client, A, () => client.query("insert into public.prayer_requests (user_id, entry_id, body) values ($1, $2, 'x')", [A, bId]))).rejects.toThrow(
      /row-level security/,
    );
    await expect(asUser(client, A, () => client.query("insert into public.prayer_requests (user_id, body) values ($1, 'x')", [B]))).rejects.toThrow(/row-level security/);
  });

  it('writing words and requests needs membership and consent; she can still read and delete', async () => {
    await client.query("insert into public.prayer_requests (user_id, body) values ($1, 'kept')", [A]);
    await client.query("update public.subscriptions set status = 'canceled' where user_id = $1", [A]);
    await asUser(client, A, async () => {
      await expect(client.query("insert into public.prayer_requests (user_id, body) values ($1, 'new')", [A])).rejects.toThrow(/row-level security/);
    });
    await asUser(client, A, async () => {
      expect((await client.query("update public.prayer_requests set answered_at = now()")).rowCount).toBe(0);
      expect((await client.query('select body from public.prayer_requests')).rows).toEqual([{ body: 'kept' }]);
      expect((await client.query('delete from public.prayer_requests')).rowCount).toBe(1);
    });
    await client.query("update public.subscriptions set status = 'active' where user_id = $1", [A]);
    await client.query('update public.profiles set health_consent_at = null, health_consent_version = null where id = $1', [A]);
    await expect(
      asUser(client, A, () => client.query("insert into public.highlighted_words (user_id, word, verse_ref) values ($1, 'w', 'John 1:1')", [A])),
    ).rejects.toThrow(/row-level security/);
  });

  it('the server has no access to her words or prayer requests', async () => {
    await expect(asServer(client, () => client.query('select * from public.highlighted_words'))).rejects.toThrow(/permission denied/);
    await expect(asServer(client, () => client.query('select * from public.prayer_requests'))).rejects.toThrow(/permission denied/);
  });

  it('deleting an entry deletes its words; its prayer request stays', async () => {
    const id = (await client.query("insert into public.journal_entries (user_id, entry_date, body) values ($1, '2026-12-02', 'A') returning id", [A])).rows[0].id;
    await client.query("insert into public.highlighted_words (user_id, entry_id, word, verse_ref) values ($1, $2, 'w', 'John 1:1')", [A, id]);
    await client.query("insert into public.prayer_requests (user_id, entry_id, body) values ($1, $2, 'r')", [A, id]);
    await asUser(client, A, () => client.query('delete from public.journal_entries where id = $1', [id]));
    // asUser rolled back; delete for real as the owner would.
    await client.query('delete from public.journal_entries where id = $1', [id]);
    expect((await client.query('select count(*)::int as n from public.highlighted_words')).rows[0].n).toBe(0);
    expect((await client.query('select entry_id from public.prayer_requests')).rows).toEqual([{ entry_id: null }]);
  });
});

run('“Your week with God”: weekly look-backs', () => {
  const client = new pg.Client({ connectionString: DATABASE_URL });
  const recap = (uid: string, week = '2026-11-30', word = 'Rest') =>
    client.query(
      `insert into public.weekly_recaps (user_id, week_start, word, blessing, themes_title, themes_body, verse_ref, verse_category, source)
       values ($1, $2, $3, 'You brought your days to God. He was with you.', 'Exhaustion.', 'You brought these to God.', 'Isaiah 40:31', 'exhaustion', 'ai')`,
      [uid, week, word],
    );

  beforeAll(async () => {
    await client.connect();
  });
  afterAll(async () => {
    await client.end();
  });
  beforeEach(async () => {
    await resetDatabase(client);
    await createUser(client, A, 'a@example.com');
    await createUser(client, B, 'b@example.com');
  });

  it('the server writes a week once and reads earlier verses; it cannot change or delete them', async () => {
    await asServer(client, async () => {
      await recap(A);
      expect((await client.query('select verse_ref from public.weekly_recaps where user_id = $1', [A])).rows).toEqual([{ verse_ref: 'Isaiah 40:31' }]);
      await expect(client.query("update public.weekly_recaps set word = 'x'")).rejects.toThrow(/permission denied/);
    });
    await expect(asServer(client, () => client.query('delete from public.weekly_recaps'))).rejects.toThrow(/permission denied/);
    await recap(A);
    await expect(recap(A)).rejects.toThrow(/duplicate key/);
  });

  it('only a Monday starts a week', async () => {
    await expect(recap(A, '2026-12-01')).rejects.toThrow(/check constraint/);
  });

  it('she reads only her own, marks pages seen, can delete; she cannot write or rewrite one', async () => {
    await recap(A);
    await recap(B, '2026-11-30', 'Held');
    await asUser(client, A, async () => {
      expect((await client.query('select word from public.weekly_recaps')).rows).toEqual([{ word: 'Rest' }]);
      const r = await client.query("update public.weekly_recaps set seen_pages = '{word,verse}' returning seen_pages");
      expect(r.rows).toEqual([{ seen_pages: ['word', 'verse'] }]);
      expect((await client.query('delete from public.weekly_recaps')).rowCount).toBe(1);
    });
    await asUser(client, A, async () => {
      await expect(client.query("update public.weekly_recaps set word = 'Rich'")).rejects.toThrow(/permission denied/);
    });
    await asUser(client, A, async () => {
      await expect(recap(A, '2026-12-07')).rejects.toThrow(/permission denied/);
    });
    await asUser(client, A, async () => {
      // B's week can't be seen, marked or removed.
      expect((await client.query("update public.weekly_recaps set seen_pages = '{word}' where word = 'Held'")).rowCount).toBe(0);
      expect((await client.query("delete from public.weekly_recaps where word = 'Held'")).rowCount).toBe(0);
    });
    await asUser(client, null, async () => {
      await expect(client.query('select * from public.weekly_recaps')).rejects.toThrow(/permission denied/);
    });
  });

  it('recap_journal_week(): the server sees dates and categories of unlocked entries only, never text', async () => {
    await client.query(
      `insert into public.journal_entries (user_id, entry_date, body, categories, locked) values
         ($1, '2026-12-01', 'open entry', '{money}', false),
         ($1, '2026-12-02', 'LOCKED secret', '{fear}', true),
         ($1, '2026-12-08', 'next week', '{rest}', false),
         ($2, '2026-12-01', 'B entry', '{kids}', false)`,
      [A, B],
    );
    const rows = await asServer(client, async () => (await client.query("select * from public.recap_journal_week($1, '2026-11-30')", [A])).rows);
    expect(rows).toEqual([{ entry_date: expect.anything(), categories: ['money'] }]);
    expect(Object.keys(rows[0])).toEqual(['entry_date', 'categories']);
    // She (or anyone signed in) can't call it; the server still can't read journal_entries itself.
    await expect(asUser(client, A, () => client.query("select * from public.recap_journal_week($1, '2026-11-30')", [A]))).rejects.toThrow(/permission denied/);
    await expect(asServer(client, () => client.query('select * from public.journal_entries'))).rejects.toThrow(/permission denied/);
  });

  it('AI usage can record the recap', async () => {
    await asServer(client, () => client.query("insert into public.ai_calls (user_id, kind) values ($1, 'recap')", [A]));
  });
});

// Gift and church codes: in their own file, run here so database tests never overlap.
import './codes.rls';

// Ask for Wisdom: saved answers.
import './wisdom.rls';

// Morning reminders: phones and the due list.
import './reminders.rls';

// Milestone 10: admin area, verse review, account deletion.
import './admin.rls';

// Cancellation flow: cancellations, answers, email updates.
import './cancellation.rls';

// Church sponsorship: paid batches, private links, sponsor-a-mom counters, year-ending emails.
import './church.rls';

// Emergency switches: AI writing off, maintenance page, sign everyone out.
import './switches.rls';
