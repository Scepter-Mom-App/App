// Helpers for database tests. Requires DATABASE_URL pointing at a throwaway
// Postgres database (a local one, or the service container in GitHub Actions).
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';

export const DATABASE_URL = process.env.DATABASE_URL;

const root = join(import.meta.dirname, '..');

/** Wipe the test database and rebuild it from the shim plus every migration, in order. */
export async function resetDatabase(client: pg.Client) {
  await client.query(readFileSync(join(root, 'tests', 'auth-shim.sql'), 'utf8'));
  const dir = join(root, 'migrations');
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
    await client.query(readFileSync(join(dir, file), 'utf8'));
  }
}

/** Run queries as a signed-in user (role "authenticated" with her id), then roll back. */
export async function asUser<T>(client: pg.Client, userId: string | null, fn: () => Promise<T>): Promise<T> {
  await client.query('begin');
  try {
    if (userId) {
      await client.query('set local role authenticated');
      await client.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: userId, role: 'authenticated' })]);
    } else {
      await client.query('set local role anon');
    }
    return await fn();
  } finally {
    await client.query('rollback');
  }
}

/** Create an auth user the way Supabase does on sign-up (fires the profile trigger). */
export async function createUser(client: pg.Client, id: string, email: string) {
  await client.query('insert into auth.users (id, email) values ($1, $2)', [id, email]);
}

/** Run queries as the server (service_role, which bypasses RLS), then roll back. */
export async function asServer<T>(client: pg.Client, fn: () => Promise<T>): Promise<T> {
  await client.query('begin');
  try {
    await client.query('set local role service_role');
    return await fn();
  } finally {
    await client.query('rollback');
  }
}

/** She agreed to the health data consent (needed to write in the journal). */
export async function giveConsent(client: pg.Client, ...ids: string[]) {
  await client.query("update public.profiles set health_consent_at = now(), health_consent_version = 'test' where id = any($1)", [ids]);
}
