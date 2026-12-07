// Morning reminders (Milestone 9): her phones are hers; the server sends only what is due. Loaded by rls.test.ts.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import pg from 'pg';
import { DATABASE_URL, asServer, asUser, createUser, resetDatabase } from './db';

const A = '00000000-0000-4000-8000-00000000000a';
const B = '00000000-0000-4000-8000-00000000000b';
const run = DATABASE_URL ? describe : describe.skip;
const P256 = 'BPx' + 'a'.repeat(84);
const AUTH = 'abcdefghijklmnopqrstuv';

run('morning reminders', () => {
  const client = new pg.Client({ connectionString: DATABASE_URL });
  const addPhone = (user: string, endpoint: string) =>
    client.query('insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values ($1, $2, $3, $4) returning id', [
      user,
      endpoint,
      P256,
      AUTH,
    ]);
  const due = (now: string) =>
    asServer(client, async () => (await client.query('select subscription_id, kind, local_date::text as local_date from public.due_reminders($1) order by kind', [now])).rows);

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
    await client.query(
      "update public.profiles set first_name = 'Ruth', onboarded_at = now(), reminder_time = '06:30', timezone = 'America/Chicago' where id = $1",
      [A],
    );
    await client.query("update public.profiles set first_name = 'Naomi', onboarded_at = now(), reminder_time = '07:00', timezone = 'America/New_York' where id = $1", [B]);
  });

  it('she adds, sees and removes her own phones; nobody else can', async () => {
    await addPhoneCommitted(client, A, 'https://push.example.com/a1');
    expect(await asUser(client, B, async () => (await client.query('select * from public.push_subscriptions')).rows)).toEqual([]);
    expect(await asUser(client, B, async () => (await client.query('delete from public.push_subscriptions')).rowCount)).toBe(0);
    await asUser(client, A, async () => {
      expect((await client.query('select endpoint from public.push_subscriptions')).rows).toEqual([{ endpoint: 'https://push.example.com/a1' }]);
      expect((await client.query('delete from public.push_subscriptions')).rowCount).toBe(1);
    });
    await expect(asUser(client, A, () => addPhone(B, 'https://push.example.com/b1'))).rejects.toThrow(/row-level security/);
    await expect(asUser(client, A, () => client.query("update public.push_subscriptions set last_sent_on = '2026-12-07'"))).rejects.toThrow(
      /permission denied/,
    );
    await expect(asUser(client, null, () => client.query('select * from public.push_subscriptions'))).rejects.toThrow(/permission denied/);
  });

  it('only real https push addresses are accepted', async () => {
    await expect(asUser(client, A, () => addPhone(A, 'http://push.example.com/a'))).rejects.toThrow(/check constraint/);
  });

  it('the push key pair and the due list are for the server only', async () => {
    await expect(asUser(client, A, () => client.query('select * from public.push_keys'))).rejects.toThrow(/permission denied/);
    await expect(asUser(client, A, () => client.query('select * from public.due_reminders()'))).rejects.toThrow(/permission denied/);
    await expect(asUser(client, null, () => client.query('select * from public.due_reminders()'))).rejects.toThrow(/permission denied/);
    await asServer(client, async () => {
      await client.query(`insert into public.push_keys (public_key, private_jwk) values ('pub', '{"kty":"EC"}')`);
      expect((await client.query('select public_key from public.push_keys')).rows).toEqual([{ public_key: 'pub' }]);
    });
  });

  it('a reminder is due from her time, in her time zone, once per phone per day', async () => {
    const id = await addPhoneCommitted(client, A, 'https://push.example.com/a1');
    // 6:29 AM in Chicago is 12:29 UTC (December): not yet.
    expect(await due('2026-12-07T12:29:00Z')).toEqual([]);
    // 6:35 AM in Chicago.
    expect(await due('2026-12-07T12:35:00Z')).toEqual([{ subscription_id: id, kind: 'morning', local_date: '2026-12-07' }]);
    // 9:31 AM: more than 3 hours late, so not sent at all.
    expect(await due('2026-12-07T15:31:00Z')).toEqual([]);
    // Once sent today, not again; tomorrow, yes.
    await client.query("update public.push_subscriptions set last_sent_on = '2026-12-07' where id = $1", [id]);
    expect(await due('2026-12-07T13:00:00Z')).toEqual([]);
    expect(await due('2026-12-08T12:40:00Z')).toEqual([{ subscription_id: id, kind: 'morning', local_date: '2026-12-08' }]);
  });

  it('evening: members (and trial) only, at her evening time, once a day; at most one of each a day', async () => {
    const id = await addPhoneCommitted(client, A, 'https://push.example.com/a1');
    await client.query("update public.profiles set evening_reminder = true, evening_reminder_time = '20:30' where id = $1", [A]);
    // 8:35 PM in Chicago = 02:35 UTC the next day. Not a member: no evening reminder.
    expect(await due('2026-12-08T02:35:00Z')).toEqual([]);
    await client.query("insert into public.subscriptions (user_id, status, plan) values ($1, 'trialing', 'monthly')", [A]);
    expect(await due('2026-12-08T02:35:00Z')).toEqual([{ subscription_id: id, kind: 'evening', local_date: '2026-12-07' }]);
    await client.query("update public.push_subscriptions set last_evening_on = '2026-12-07' where id = $1", [id]);
    expect(await due('2026-12-08T03:00:00Z')).toEqual([]);
    // The morning reminder is its own, and evening's being sent doesn't stop tomorrow morning's.
    expect(await due('2026-12-08T12:35:00Z')).toEqual([{ subscription_id: id, kind: 'morning', local_date: '2026-12-08' }]);
  });

  it('never after 10 PM her time, even when a run is late', async () => {
    await addPhoneCommitted(client, A, 'https://push.example.com/a1');
    await client.query("insert into public.subscriptions (user_id, status, plan) values ($1, 'active', 'yearly')", [A]);
    await client.query("update public.profiles set morning_reminder = false, evening_reminder = true, evening_reminder_time = '21:30' where id = $1", [A]);
    expect(await due('2026-12-08T03:45:00Z')).toHaveLength(1); // 9:45 PM
    expect(await due('2026-12-08T04:01:00Z')).toEqual([]); // 10:01 PM
    // Times at or after 10 PM can't be saved.
    await expect(client.query("update public.profiles set evening_reminder_time = '22:15' where id = $1", [A])).rejects.toThrow(/reminders_before_ten/);
  });

  it('follows daylight saving: 7:30 AM stays 7:30 AM her time', async () => {
    const id = await addPhoneCommitted(client, A, 'https://push.example.com/a1');
    await client.query("update public.profiles set reminder_time = '07:30' where id = $1", [A]);
    // Chicago is UTC-5 in summer (7:30 = 12:30 UTC) and UTC-6 in winter (7:30 = 13:30 UTC).
    expect(await due('2026-07-07T12:31:00Z')).toEqual([{ subscription_id: id, kind: 'morning', local_date: '2026-07-07' }]);
    expect(await due('2026-12-07T12:31:00Z')).toEqual([]);
    expect(await due('2026-12-07T13:31:00Z')).toEqual([{ subscription_id: id, kind: 'morning', local_date: '2026-12-07' }]);
  });

  it('turned off means nothing is sent', async () => {
    await addPhoneCommitted(client, A, 'https://push.example.com/a1');
    expect(await asUser(client, A, async () => (await client.query('update public.profiles set morning_reminder = false where id = $1', [A])).rowCount)).toBe(1);
    await client.query('update public.profiles set morning_reminder = false, evening_reminder = false where id = $1', [A]);
    expect(await due('2026-12-07T12:35:00Z')).toEqual([]);
  });

  it('she can choose her reminders and times; the phone list for a test reminder is the server’s', async () => {
    await asUser(client, A, () =>
      client.query("update public.profiles set morning_reminder = true, evening_reminder = true, reminder_time = '07:30', evening_reminder_time = '20:30' where id = $1", [A]),
    );
    await expect(asUser(client, A, () => client.query('select * from public.reminder_phones($1)', [A]))).rejects.toThrow(/permission denied/);
    const id = await addPhoneCommitted(client, A, 'https://push.example.com/a1');
    expect(await asServer(client, async () => (await client.query('select subscription_id from public.reminder_phones($1)', [A])).rows)).toEqual([{ subscription_id: id }]);
  });

  it('never leads to a paywall: after her free prayers, only members get reminders', async () => {
    await addPhoneCommitted(client, A, 'https://push.example.com/a1');
    for (const d of ['2026-12-01', '2026-12-02', '2026-12-03']) {
      await client.query(
        "insert into public.prayers (user_id, prayer_date, categories, verse_category, verse_ref, prayer, step, source) values ($1, $2, '{fear}', 'fear', 'Psalm 4:8', $3, 'Take one slow breath.', 'fallback')",
        [A, d, 'Lord, ' + 'thank You for this day. '.repeat(3) + 'Amen.'],
      );
    }
    expect(await due('2026-12-07T12:35:00Z')).toEqual([]);
    await client.query("insert into public.subscriptions (user_id, status, plan) values ($1, 'active', 'yearly')", [A]);
    expect(await due('2026-12-07T12:35:00Z')).toHaveLength(1);
  });

  it('the server marks sent and removes phones that are gone, and changes nothing else', async () => {
    const id = await addPhoneCommitted(client, A, 'https://push.example.com/a1');
    await asServer(client, async () => {
      expect((await client.query("update public.push_subscriptions set last_sent_on = '2026-12-07' where id = $1", [id])).rowCount).toBe(1);
      expect((await client.query('delete from public.push_subscriptions where id = $1', [id])).rowCount).toBe(1);
    });
    await expect(asServer(client, () => client.query("update public.push_subscriptions set endpoint = 'https://evil.example.com'"))).rejects.toThrow(
      /permission denied/,
    );
  });

  it('her phones are removed with her account', async () => {
    await addPhoneCommitted(client, A, 'https://push.example.com/a1');
    await client.query('delete from auth.users where id = $1', [A]);
    expect((await client.query('select count(*)::int as n from public.push_subscriptions')).rows[0].n).toBe(0);
  });
});

/** Adds a phone as she would (role authenticated) and keeps it. */
async function addPhoneCommitted(client: pg.Client, user: string, endpoint: string): Promise<string> {
  await client.query('begin');
  await client.query('set local role authenticated');
  await client.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: user, role: 'authenticated' })]);
  const r = await client.query('insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values ($1, $2, $3, $4) returning id', [
    user,
    endpoint,
    'BPx' + 'a'.repeat(84),
    'abcdefghijklmnopqrstuv',
  ]);
  await client.query('commit');
  return r.rows[0].id as string;
}
