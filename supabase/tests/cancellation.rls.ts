// Cancellation flow (Barbara, 2026-12-09): cancellations, answers to "What could we have done better?", email updates.
// Loaded by rls.test.ts.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import pg from 'pg';
import { DATABASE_URL, asServer, asUser, createUser, resetDatabase } from './db';

const ADMIN = '00000000-0000-4000-8000-0000000000ad';
const A = '00000000-0000-4000-8000-00000000000a';
const B = '00000000-0000-4000-8000-00000000000b';
const run = DATABASE_URL ? describe : describe.skip;

run('cancellation flow', () => {
  const client = new pg.Client({ connectionString: DATABASE_URL });
  const cancel = async (user: string, opts: { rejoined?: boolean } = {}) =>
    (
      await client.query(
        "insert into public.cancellations (user_id, stripe_subscription_id, plan, access_until, rejoined_at) values ($1, 'sub_1', 'yearly', now() + interval '20 days', $2) returning id",
        [user, opts.rejoined ? new Date().toISOString() : null],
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
    await createUser(client, ADMIN, 'admin@example.com');
    await createUser(client, A, 'a@example.com');
    await createUser(client, B, 'b@example.com');
    await client.query('insert into public.admins (user_id) values ($1)', [ADMIN]);
    await client.query("update public.profiles set first_name = 'Ruth', children_names = '{Sam}' where id = $1", [A]);
  });

  it('moms cannot read or write cancellations or answers, not even their own', async () => {
    const id = await cancel(A);
    await client.query("insert into public.cancel_feedback (cancellation_id, answer) values ($1, 'More prayers for teens.')", [id]);
    for (const who of [A, null]) {
      await expect(asUser(client, who, () => client.query('select * from public.cancellations'))).rejects.toThrow(/permission denied/);
      await expect(asUser(client, who, () => client.query('select * from public.cancel_feedback'))).rejects.toThrow(/permission denied/);
      await expect(
        asUser(client, who, () => client.query("insert into public.cancel_feedback (cancellation_id, answer) values ($1, 'x')", [id])),
      ).rejects.toThrow(/permission denied/);
    }
    await expect(asUser(client, A, () => client.query('select public.cancel_contact($1)', [A]))).rejects.toThrow(/permission denied/);
    // Her own profile row can't set the email-updates date: only the server does, after she ticks the box.
    await expect(asUser(client, A, () => client.query('update public.profiles set email_updates_at = now() where id = $1', [A]))).rejects.toThrow(
      /permission denied/,
    );
  });

  it('the server writes what the webhook and the email function need, with one open cancellation per mom', async () => {
    await asServer(client, async () => {
      const made = await client.query(
        "insert into public.cancellations (user_id, stripe_subscription_id, plan, access_until) values ($1, 'sub_1', 'founding', now()) returning id",
        [A],
      );
      const id = made.rows[0].id;
      // The same news twice: the second open one is refused (one email).
      await client.query('savepoint twice');
      await expect(
        client.query("insert into public.cancellations (user_id, stripe_subscription_id, plan) values ($1, 'sub_1', 'founding')", [A]),
      ).rejects.toThrow(/cancellations_one_open/);
      await client.query('rollback to savepoint twice');
      await client.query("update public.cancellations set token_hash = 'abc', emailed_at = now(), list_synced_at = now() where id = $1", [id]);
      const contact = await client.query('select public.cancel_contact($1) as c', [A]);
      expect(contact.rows[0].c).toEqual({ email: 'a@example.com', first_name: 'Ruth', timezone: expect.any(String), email_updates: false });
      await client.query('update public.profiles set email_updates_at = now() where id = $1', [A]);
      expect((await client.query('select public.cancel_contact($1) as c', [A])).rows[0].c.email_updates).toBe(true);
      await client.query("insert into public.cancel_feedback (cancellation_id, answer, contact_ok) values ($1, 'Too pricey.', false)", [id]);
      await client.query(
        "insert into public.cancel_feedback (cancellation_id, answer, contact_ok) values ($1, 'Too pricey for me.', true) on conflict (cancellation_id) do update set answer = excluded.answer, contact_ok = excluded.contact_ok",
        [id],
      );
      // She rejoins: closed, and a new cancellation may open later.
      await client.query("update public.cancellations set rejoined_at = now(), rejoin_synced_at = now() where user_id = $1 and rejoined_at is null", [A]);
      await client.query("insert into public.cancellations (user_id, stripe_subscription_id, plan) values ($1, 'sub_2', 'monthly')", [A]);
      expect((await client.query('select count(*)::int as n from public.cancellations where user_id = $1', [A])).rows[0].n).toBe(2);
      // "Send me prayers and updates by email"
      await client.query('update public.profiles set email_updates_at = now() where id = $1 and email_updates_at is null', [A]);
      expect((await client.query('select email_updates_at from public.profiles where id = $1', [A])).rows[0].email_updates_at).not.toBeNull();
    });
    // The server never deletes them (account deletion does, by cascade).
    await expect(asServer(client, () => client.query('delete from public.cancellations'))).rejects.toThrow(/permission denied/);
  });

  it('Barbara sees answers anonymously (names hidden, no email) unless the mom said it is okay to write back', async () => {
    const a = await cancel(A);
    const b = await cancel(B);
    await client.query("insert into public.cancel_feedback (cancellation_id, answer, contact_ok) values ($1, 'Ruth here. Sam and I loved it, money is tight.', false)", [a]);
    await client.query("insert into public.cancel_feedback (cancellation_id, answer, contact_ok) values ($1, 'I wanted more night prayers.', true)", [b]);

    await expect(asUser(client, A, () => client.query('select * from public.admin_cancel_feedback()'))).rejects.toThrow(/not allowed/);
    const rows = await asUser(client, ADMIN, async () => (await client.query('select * from public.admin_cancel_feedback() order by email nulls first')).rows);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ plan: 'yearly', answer: '[name] here. [name] and I loved it, money is tight.', email: null });
    expect(rows[1]).toMatchObject({ plan: 'yearly', answer: 'I wanted more night prayers.', email: 'b@example.com' });
  });

  it('deleting her account removes her cancellations and answers', async () => {
    const a = await cancel(A, { rejoined: true });
    await client.query("insert into public.cancel_feedback (cancellation_id, answer) values ($1, 'Fine.')", [a]);
    await client.query('delete from auth.users where id = $1', [A]);
    expect((await client.query('select count(*)::int as n from public.cancellations')).rows[0].n).toBe(0);
    expect((await client.query('select count(*)::int as n from public.cancel_feedback')).rows[0].n).toBe(0);
  });
});
