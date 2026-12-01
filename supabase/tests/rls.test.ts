// Row Level Security tests: the privacy promises, checked against a real database.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import pg from 'pg';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CATEGORIES } from '../../src/data/categories';
import { onboardingRow } from '../../src/lib/profile';
import { DATABASE_URL, asUser, createUser, resetDatabase } from './db';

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

describe('database and app agree', () => {
  it('the allowed heart categories match src/data/categories.ts', () => {
    const sql = readFileSync(join(import.meta.dirname, '..', 'migrations', '20261201000000_profiles.sql'), 'utf8');
    const block = sql.match(/heart_categories <@ array\[([\s\S]*?)\]/)![1];
    const ids = [...block.matchAll(/'([^']+)'/g)].map((m) => m[1]);
    expect(ids.sort()).toEqual(CATEGORIES.map((c) => c.id).sort());
  });
});
