// Gift and church codes (Milestone 6): redeeming, membership, Barbara's admin page, privacy.
// Loaded by rls.test.ts so all database tests run one after another on the same database.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import pg from 'pg';
import { DATABASE_URL, asServer, asUser, createUser, giveConsent, resetDatabase } from './db';

const A = '00000000-0000-4000-8000-00000000000a';
const B = '00000000-0000-4000-8000-00000000000b';
const ADMIN = '00000000-0000-4000-8000-0000000000ad';

const run = DATABASE_URL ? describe : describe.skip;

run('gift and church codes', () => {
  const client = new pg.Client({ connectionString: DATABASE_URL });

  /** Run as a user and keep the result (asUser rolls back). */
  const commitAs = async <T>(userId: string, fn: () => Promise<T>): Promise<T> => {
    await client.query('begin');
    try {
      await client.query('set local role authenticated');
      await client.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: userId, role: 'authenticated' })]);
      const out = await fn();
      await client.query('commit');
      return out;
    } catch (e) {
      await client.query('rollback');
      throw e;
    }
  };
  const redeem = (user: string, code: string) =>
    commitAs(user, async () => (await client.query('select public.redeem_code($1) as r', [code])).rows[0].r as string);
  const giftCode = async (session = 'cs_test_1', name = 'Ruth', message = 'For you') =>
    (await asServerKeep(() => client.query('select public.create_gift_code($1, $2, $3) as c', [session, name, message]))).rows[0].c as string;
  const asServerKeep = async <T>(fn: () => Promise<T>): Promise<T> => {
    await client.query('begin');
    await client.query('set local role service_role');
    try {
      const out = await fn();
      await client.query('commit');
      return out;
    } catch (e) {
      await client.query('rollback');
      throw e;
    }
  };
  const churchBatch = (count: number, expires = '2099-01-01', church = 'Grace Chapel') =>
    commitAs(ADMIN, async () => (await client.query('select public.create_church_codes($1, $2, $3) as id', [church, count, expires])).rows[0].id as string);
  const member = async (user: string) => (await client.query('select public.has_membership($1) as m', [user])).rows[0].m as boolean;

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
    await createUser(client, ADMIN, 'admin@example.com');
    await client.query('insert into public.admins (user_id) values ($1)', [ADMIN]);
  });

  it('a gift code looks like XXXXX-XXXXX with easy-to-read letters, and the same payment gives the same code', async () => {
    const c = await giftCode();
    expect(c).toMatch(/^[2-9A-HJ-NP-Z]{5}-[2-9A-HJ-NP-Z]{5}$/);
    expect(await giftCode()).toBe(c);
    expect(await giftCode('cs_test_2')).not.toBe(c);
  });

  it('redeeming a gift gives her one free year; the code then works for nobody else', async () => {
    const c = await giftCode();
    expect(await member(A)).toBe(false);
    expect(await redeem(A, c.toLowerCase().replace('-', ' '))).toBe('ok'); // typed loosely still works
    expect(await member(A)).toBe(true);
    const { rows } = await client.query("select kind, ends_at = starts_at + interval '1 year' as one_year from public.code_memberships where user_id = $1", [A]);
    expect(rows[0]).toEqual({ kind: 'gift', one_year: true });
    expect(await redeem(A, c)).toBe('ok'); // tapping twice is harmless
    expect(await redeem(B, c)).toBe('used');
    expect(await member(B)).toBe(false);
  });

  it('she can write in the journal with a code year', async () => {
    const c = await giftCode();
    await giveConsent(client, A);
    await redeem(A, c);
    await asUser(client, A, () => client.query("insert into public.journal_entries (user_id, entry_date, body) values ($1, '2026-12-06', 'words')", [A]));
  });

  it('an ended code year no longer counts', async () => {
    await redeem(A, await giftCode());
    await client.query("update public.code_memberships set ends_at = now() - interval '1 day' where user_id = $1", [A]);
    expect(await member(A)).toBe(false);
    expect((await asServer(client, () => client.query('select public.membership_status($1) as s', [A]))).rows[0].s).toBeNull();
  });

  it('a mom who already pays keeps the code unused (to pass on or use later)', async () => {
    await client.query("insert into public.subscriptions (user_id, status, plan) values ($1, 'active', 'yearly')", [A]);
    const c = await giftCode();
    expect(await redeem(A, c)).toBe('member');
    expect((await client.query('select redeemed_by from public.membership_codes where code = $1', [c])).rows[0].redeemed_by).toBeNull();
    // After her membership ends, the same code works.
    await client.query("update public.subscriptions set status = 'canceled' where user_id = $1", [A]);
    expect(await redeem(A, c)).toBe('ok');
  });

  it('membership_status: Stripe status when it gives access, otherwise "gift" during a code year', async () => {
    const status = async () => (await asServer(client, () => client.query('select public.membership_status($1) as s', [A]))).rows[0].s;
    expect(await status()).toBeNull();
    await client.query("insert into public.subscriptions (user_id, status, plan) values ($1, 'canceled', 'yearly')", [A]);
    expect(await status()).toBe('canceled');
    await redeem(A, await giftCode());
    expect(await status()).toBe('gift');
    await client.query("update public.subscriptions set status = 'active' where user_id = $1", [A]);
    expect(await status()).toBe('active');
    await expect(asUser(client, A, () => client.query('select public.membership_status($1)', [A]))).rejects.toThrow(/permission denied/);
  });

  it('wrong codes: invalid, and after 10 wrong tries in a day she is asked to wait', async () => {
    for (let i = 0; i < 10; i++) expect(await redeem(A, 'AAAAA-AAAAA')).toBe('invalid');
    expect(await redeem(A, await giftCode())).toBe('too_many');
    expect(await redeem(B, 'nonsense')).toBe('invalid');
  });

  it('a signed-out visitor cannot redeem', async () => {
    const c = await giftCode();
    await expect(asUser(client, null, () => client.query('select public.redeem_code($1)', [c]))).rejects.toThrow(/permission denied/);
  });

  it('church codes: Barbara makes a batch; each code works once; expired codes stop working', async () => {
    const id = await churchBatch(5);
    const codes = await commitAs(ADMIN, async () => (await client.query('select * from public.batch_codes($1)', [id])).rows);
    expect(codes).toHaveLength(5);
    expect(new Set(codes.map((c) => c.code)).size).toBe(5);
    expect(await redeem(A, codes[0].code)).toBe('ok');
    const { rows } = await client.query('select kind, church_name from public.code_memberships where user_id = $1', [A]);
    expect(rows[0]).toEqual({ kind: 'church', church_name: 'Grace Chapel' });
    const batches = await commitAs(ADMIN, async () => (await client.query('select church_name, total, used from public.church_batches()')).rows);
    expect(batches).toEqual([{ church_name: 'Grace Chapel', total: 5, used: 1 }]);
    const after = await commitAs(ADMIN, async () => (await client.query('select redeemed from public.batch_codes($1)', [id])).rows);
    expect(after.filter((r) => r.redeemed)).toHaveLength(1);

    await client.query("update public.code_batches set expires_on = current_date - 1 where id = $1", [id]);
    expect(await redeem(B, codes[1].code)).toBe('expired');
    expect(await member(A)).toBe(true); // her year already started stays
  });

  it('church batches: sensible limits', async () => {
    await expect(churchBatch(0)).rejects.toThrow(/between 1 and 500/);
    await expect(churchBatch(501)).rejects.toThrow(/between 1 and 500/);
    await expect(churchBatch(3, '2000-01-01')).rejects.toThrow(/future/);
  });

  it('only Barbara (an admin) can make or see codes; nobody can read code tables directly', async () => {
    await expect(asUser(client, A, () => client.query("select public.create_church_codes('X Church', 3, '2099-01-01')"))).rejects.toThrow(/not allowed/);
    await expect(asUser(client, A, () => client.query('select * from public.church_batches()'))).rejects.toThrow(/not allowed/);
    await expect(asUser(client, A, () => client.query('select * from public.gift_counts()'))).rejects.toThrow(/not allowed/);
    await expect(asUser(client, A, () => client.query('select * from public.batch_codes(gen_random_uuid())'))).rejects.toThrow(/not allowed/);
    for (const t of ['membership_codes', 'code_batches', 'code_attempts']) {
      await expect(asUser(client, A, () => client.query(`select * from public.${t}`))).rejects.toThrow(/permission denied/);
      await expect(asUser(client, ADMIN, () => client.query(`select * from public.${t}`))).rejects.toThrow(/permission denied/);
      await expect(asUser(client, null, () => client.query(`select * from public.${t}`))).rejects.toThrow(/permission denied/);
    }
    await expect(asUser(client, A, () => client.query("select public.create_gift_code('cs_x', null, null)"))).rejects.toThrow(/permission denied/);
    await expect(asUser(client, A, () => client.query('select public.new_membership_code()'))).rejects.toThrow(/permission denied/);
    // She cannot make herself an admin or give herself a year.
    await expect(asUser(client, A, () => client.query('insert into public.admins (user_id) values ($1)', [A]))).rejects.toThrow(/permission denied/);
    await expect(
      asUser(client, A, () => client.query("insert into public.code_memberships (user_id, code, kind, ends_at) values ($1, 'X', 'gift', now())", [A])),
    ).rejects.toThrow(/permission denied/);
  });

  it('is_admin() is true only for Barbara; she sees only her own admin row', async () => {
    expect((await asUser(client, ADMIN, () => client.query('select public.is_admin() as a'))).rows[0].a).toBe(true);
    expect((await asUser(client, A, () => client.query('select public.is_admin() as a'))).rows[0].a).toBe(false);
    expect((await asUser(client, A, () => client.query('select * from public.admins'))).rows).toEqual([]);
  });

  it('gift_counts(): numbers only', async () => {
    await redeem(A, await giftCode('cs_1'));
    await giftCode('cs_2');
    const rows = await commitAs(ADMIN, async () => (await client.query('select * from public.gift_counts()')).rows);
    expect(rows).toEqual([{ sold: 2, redeemed: 1 }]);
  });

  it('she reads only her own code year', async () => {
    await redeem(A, await giftCode('cs_1'));
    await redeem(B, await giftCode('cs_2'));
    const rows = await asUser(client, A, async () => (await client.query('select user_id, kind from public.code_memberships')).rows);
    expect(rows).toEqual([{ user_id: A, kind: 'gift' }]);
  });

  it('the server can do every step of a gift: make the code, read it for the gift card, mark it emailed', async () => {
    await asServer(client, async () => {
      const c = (await client.query("select public.create_gift_code('cs_9', 'Ruth', 'Love, Mom') as c")).rows[0].c;
      const row = (await client.query("select code, recipient_name, message, emailed_at from public.membership_codes where stripe_session_id = 'cs_9'")).rows[0];
      expect(row).toEqual({ code: c, recipient_name: 'Ruth', message: 'Love, Mom', emailed_at: null });
      await client.query("update public.membership_codes set emailed_at = now() where stripe_session_id = 'cs_9'");
      await client.query('select public.membership_status($1)', [A]);
      await client.query('select ends_at, kind, church_name from public.code_memberships where user_id = $1', [A]);
      // Never anything else.
      await expect(client.query("update public.membership_codes set redeemed_by = null where stripe_session_id = 'cs_9'")).rejects.toThrow(/permission denied/);
    });
  });
});
