// Emergency switches (incident response plan, 2026-12-18): AI writing off, maintenance page, sign everyone out.
// Loaded by rls.test.ts.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import pg from 'pg';
import { DATABASE_URL, asServer, asUser, createUser, resetDatabase } from './db';

const ADMIN = '00000000-0000-4000-8000-0000000000ad';
const A = '00000000-0000-4000-8000-00000000000a';
const run = DATABASE_URL ? describe : describe.skip;

run('emergency switches', () => {
  const client = new pg.Client({ connectionString: DATABASE_URL });
  const switches = async () => (await client.query('select ai_off, maintenance from public.app_switches')).rows;

  beforeAll(async () => {
    await client.connect();
  });
  afterAll(async () => {
    await client.end();
  });
  beforeEach(async () => {
    await resetDatabase(client);
    await createUser(client, ADMIN, 'admin@example.com');
    await createUser(client, A, 'a@example.com');
    await client.query('insert into public.admins (user_id) values ($1)', [ADMIN]);
  });

  it('start off; everyone (signed out too) and the server can read them', async () => {
    expect(await asUser(client, null, switches)).toEqual([{ ai_off: false, maintenance: false }]);
    expect(await asUser(client, A, switches)).toEqual([{ ai_off: false, maintenance: false }]);
    expect(await asServer(client, switches)).toEqual([{ ai_off: false, maintenance: false }]);
  });

  it('only an admin can change them, and only through admin_set_switch', async () => {
    await expect(asUser(client, A, () => client.query("select public.admin_set_switch('ai_off', true)"))).rejects.toThrow(/not allowed/);
    await expect(asUser(client, A, () => client.query('update public.app_switches set maintenance = true'))).rejects.toThrow(/permission denied/);
    await expect(asUser(client, null, () => client.query("select public.admin_set_switch('maintenance', true)"))).rejects.toThrow(/permission denied/);
    await expect(asServer(client, () => client.query('update public.app_switches set ai_off = true'))).rejects.toThrow(/permission denied/);
    const after = await asUser(client, ADMIN, async () => {
      await client.query("select public.admin_set_switch('ai_off', true)");
      await client.query("select public.admin_set_switch('maintenance', true)");
      return switches();
    });
    await expect(asUser(client, ADMIN, () => client.query("select public.admin_set_switch('everything', true)"))).rejects.toThrow(/unknown switch/);
    expect(after).toEqual([{ ai_off: true, maintenance: true }]);
  });

  it('sign everyone out: admin only, ends every session', async () => {
    await client.query('insert into auth.sessions (user_id) values ($1), ($2)', [A, ADMIN]);
    await client.query("insert into auth.refresh_tokens (token, user_id, session_id) select 't', user_id::text, id from auth.sessions");
    await expect(asUser(client, A, () => client.query('select public.admin_sign_out_everyone()'))).rejects.toThrow(/not allowed/);
    await expect(asUser(client, null, () => client.query('select public.admin_sign_out_everyone()'))).rejects.toThrow(/permission denied/);
    const left = await asUser(client, ADMIN, async () => {
      const n = (await client.query('select public.admin_sign_out_everyone() as n')).rows[0].n;
      expect(n).toBe(2);
      await client.query('reset role');
      return [(await client.query('select count(*)::int as c from auth.sessions')).rows[0].c, (await client.query('select count(*)::int as c from auth.refresh_tokens')).rows[0].c];
    });
    expect(left).toEqual([0, 0]);
  });
});
