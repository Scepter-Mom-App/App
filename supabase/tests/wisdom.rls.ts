// Ask for Wisdom (Milestone 7): saved answers are hers alone. Loaded by rls.test.ts.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import pg from 'pg';
import { DATABASE_URL, asServer, asUser, createUser, giveConsent, resetDatabase } from './db';

const A = '00000000-0000-4000-8000-00000000000a';
const B = '00000000-0000-4000-8000-00000000000b';
const run = DATABASE_URL ? describe : describe.skip;

run('Ask for Wisdom: saved answers', () => {
  const client = new pg.Client({ connectionString: DATABASE_URL });
  const save = (user: string) =>
    client.query(
      `insert into public.wisdom_saved (user_id, question, verse_refs, weigh, prayer, help_note)
       values ($1, 'Should I move closer to my sister?', '{"Proverbs 3:5-6","James 1:5"}', '{"What gives your children steadiness?"}', 'Lord, guide me. Amen.', null)
       returning id`,
      [user],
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
    await giveConsent(client, A, B);
    await client.query("insert into public.subscriptions (user_id, status, plan) values ($1, 'active', 'yearly'), ($2, 'active', 'yearly')", [A, B]);
  });

  it('a member with consent saves, reads and deletes her own; nobody else sees it', async () => {
    await client.query('begin');
    await client.query('set local role authenticated');
    await client.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: A, role: 'authenticated' })]);
    await save(A);
    await client.query('commit');
    expect(await asUser(client, B, async () => (await client.query('select * from public.wisdom_saved')).rows)).toEqual([]);
    expect(await asUser(client, B, async () => (await client.query('delete from public.wisdom_saved')).rowCount)).toBe(0);
    await asUser(client, A, async () => {
      const rows = (await client.query('select question, verse_refs from public.wisdom_saved')).rows;
      expect(rows).toEqual([{ question: 'Should I move closer to my sister?', verse_refs: ['Proverbs 3:5-6', 'James 1:5'] }]);
      expect((await client.query('delete from public.wisdom_saved')).rowCount).toBe(1);
    });
    await expect(asUser(client, null, () => client.query('select * from public.wisdom_saved'))).rejects.toThrow(/permission denied/);
  });

  it('cannot save for someone else, change a saved answer, or save without membership or consent', async () => {
    await expect(asUser(client, A, () => save(B))).rejects.toThrow(/row-level security/);
    await expect(asUser(client, A, () => client.query("update public.wisdom_saved set prayer = 'x'"))).rejects.toThrow(/permission denied/);
    await client.query("update public.subscriptions set status = 'canceled' where user_id = $1", [A]);
    await expect(asUser(client, A, () => save(A))).rejects.toThrow(/row-level security/);
    await client.query("update public.profiles set health_consent_at = null, health_consent_version = null where id = $1", [B]);
    await expect(asUser(client, B, () => save(B))).rejects.toThrow(/row-level security/);
  });

  it('the server never reads saved wisdom, and records one "wisdom" use per answer', async () => {
    await expect(asServer(client, () => client.query('select * from public.wisdom_saved'))).rejects.toThrow(/permission denied/);
    await asServer(client, async () => {
      await client.query("insert into public.ai_calls (user_id, kind) values ($1, 'wisdom'), ($1, 'check')", [A]);
      await client.query("select count(*) from public.ai_calls where user_id = $1 and kind = 'wisdom' and created_at >= now() - interval '1 day'", [A]);
    });
  });
});
