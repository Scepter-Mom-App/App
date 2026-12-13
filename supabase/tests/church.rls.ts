// Church sponsorship (Barbara, 2026-12-13): paid batches, private links (cards + counts), "sponsor a mom" counters,
// the year-ending email list, and no founding price for church moms.
// Loaded by rls.test.ts so all database tests run one after another on the same database.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import pg from 'pg';
import { DATABASE_URL, asServer, asUser, createUser, resetDatabase } from './db';

const A = '00000000-0000-4000-8000-00000000000a';
const B = '00000000-0000-4000-8000-00000000000b';
const ADMIN = '00000000-0000-4000-8000-0000000000ad';

const run = DATABASE_URL ? describe : describe.skip;

type BatchRow = { batch_id: string; church_name: string; expires_on: string; codes: string[]; cards_token: string | null; report_token: string | null };

run('church sponsorship', () => {
  const client = new pg.Client({ connectionString: DATABASE_URL });

  const keep = async <T>(role: 'service_role' | 'anon' | string, fn: () => Promise<T>): Promise<T> => {
    await client.query('begin');
    try {
      if (role === 'service_role' || role === 'anon') await client.query(`set local role ${role}`);
      else {
        await client.query('set local role authenticated');
        await client.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: role, role: 'authenticated' })]);
      }
      const out = await fn();
      await client.query('commit');
      return out;
    } catch (e) {
      await client.query('rollback');
      throw e;
    }
  };
  const buy = (session = 'cs_church_1', quantity = 5, church = 'Grace Chapel') =>
    keep('service_role', async () => {
      const { rows } = await client.query<BatchRow>(
        "select * from public.church_batch_for_session($1, $2, 'Ruth Moore', 'ruth@example.com', $3, $4)",
        [session, church, quantity, quantity * 3999],
      );
      return rows[0];
    });
  const markEmailed = (session = 'cs_church_1') => keep('service_role', () => client.query('select public.mark_church_emailed($1)', [session]));
  const redeem = (user: string, code: string) => keep(user, async () => (await client.query('select public.redeem_code($1) as r', [code])).rows[0].r as string);
  const report = (token: string) => asUser(client, null, async () => (await client.query('select * from public.church_report($1)', [token])).rows);
  const cards = (token: string) => asUser(client, null, async () => (await client.query('select * from public.church_cards($1)', [token])).rows);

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

  it('a paid church gets one code per membership, under its name, usable for 12 months; the same payment never makes more', async () => {
    const first = await buy();
    expect(first.church_name).toBe('Grace Chapel');
    expect(first.codes).toHaveLength(5);
    expect(new Set(first.codes).size).toBe(5);
    const { rows } = await client.query("select expires_on = (now() + interval '1 year')::date as year, paid_cents, sponsored from public.code_batches");
    expect(rows).toEqual([{ year: true, paid_cents: 19995, sponsored: false }]);
    const again = await buy();
    expect(again.batch_id).toBe(first.batch_id);
    expect(again.codes).toEqual(first.codes);
    expect((await client.query("select count(*)::int as n from public.membership_codes where kind = 'church'")).rows[0].n).toBe(5);
  });

  it('link tokens are only returned until the email is sent, and only their hashes are stored', async () => {
    const first = await buy();
    expect(first.cards_token).toMatch(/^[0-9a-f]{64}$/);
    expect(first.report_token).toMatch(/^[0-9a-f]{64}$/);
    expect(first.cards_token).not.toBe(first.report_token);
    const stored = (await client.query('select cards_token_hash, report_token_hash from public.code_batches')).rows[0];
    expect(Object.values(stored)).not.toContain(first.cards_token);
    // A retried email gets fresh links; the old ones stop working.
    const retry = await buy();
    expect(retry.cards_token).not.toBe(first.cards_token);
    expect(await cards(first.cards_token!)).toEqual([]);
    expect((await cards(retry.cards_token!))[0].codes).toHaveLength(5);
    await markEmailed();
    const after = await buy();
    expect(after.cards_token).toBeNull();
    expect(after.report_token).toBeNull();
    expect((await cards(retry.cards_token!))[0].codes).toHaveLength(5); // links already sent keep working
  });

  it('a church code redeems on the same screen for one free year; the report shows counts only, never who', async () => {
    const b = await buy();
    expect(await redeem(A, b.codes[0])).toBe('ok');
    const { rows } = await client.query("select kind, church_name, ends_at = starts_at + interval '1 year' as one_year from public.code_memberships where user_id = $1", [A]);
    expect(rows[0]).toEqual({ kind: 'church', church_name: 'Grace Chapel', one_year: true });

    const r = await report(b.report_token!);
    expect(r).toHaveLength(1);
    expect(Object.keys(r[0]).sort()).toEqual(['church_name', 'expires_on', 'redeemed', 'total']);
    expect(r[0]).toMatchObject({ church_name: 'Grace Chapel', total: 5, redeemed: 1 });
    // The cards leave out the used code.
    const c = await cards(b.cards_token!);
    expect(c[0].codes).toHaveLength(4);
    expect(c[0].codes).not.toContain(b.codes[0]);
  });

  it('each link opens only its own page; a wrong or short token shows nothing', async () => {
    const b = await buy();
    expect(await report(b.cards_token!)).toEqual([]);
    expect(await cards(b.report_token!)).toEqual([]);
    expect(await report('0'.repeat(64))).toEqual([]);
    expect(await report('')).toEqual([]);
    expect(await cards(b.cards_token!.slice(0, 32))).toEqual([]);
  });

  it('codes stop working 12 months after purchase', async () => {
    const b = await buy();
    await client.query("update public.code_batches set expires_on = current_date - 1");
    expect(await redeem(A, b.codes[0])).toBe('expired');
  });

  it('moms and visitors cannot make batches, read batches or contact details, or mark emails', async () => {
    await buy();
    for (const who of [A, null]) {
      await expect(asUser(client, who, () => client.query("select * from public.church_batch_for_session('cs_x', 'X', 'Y', 'y@example.com', 5, 100)"))).rejects.toThrow(/permission denied/);
      await expect(asUser(client, who, () => client.query('select contact_email from public.code_batches'))).rejects.toThrow(/permission denied/);
      await expect(asUser(client, who, () => client.query("select public.mark_church_emailed('cs_church_1')"))).rejects.toThrow(/permission denied/);
      await expect(asUser(client, who, () => client.query('select * from public.church_years_ending()'))).rejects.toThrow(/permission denied/);
      await expect(asUser(client, who, () => client.query('select public.had_church_year($1)', [A]))).rejects.toThrow(/permission denied/);
    }
    await expect(asUser(client, A, () => client.query('select * from public.admin_sponsorship()'))).rejects.toThrow(/not allowed/);
    await expect(asUser(client, A, () => client.query("select public.create_church_codes('X Church', 1, '2099-01-01', true)"))).rejects.toThrow(/not allowed/);
  });

  it('admin sees each batch with date, quantity, amount paid and redemptions; hand-made batches show no amount', async () => {
    const b = await buy();
    await redeem(A, b.codes[1]);
    await keep(ADMIN, () => client.query("select public.create_church_codes('Hope Church', 3, '2099-01-01')"));
    const rows = (await keep(ADMIN, () => client.query('select church_name, total, used, paid_cents, contact_name, sponsored from public.church_batches() order by church_name'))).rows;
    expect(rows).toEqual([
      { church_name: 'Grace Chapel', total: 5, used: 1, paid_cents: 19995, contact_name: 'Ruth Moore', sponsored: false },
      { church_name: 'Hope Church', total: 3, used: 0, paid_cents: null, contact_name: null, sponsored: false },
    ]);
  });

  it('sponsor a mom: paid memberships, one earned per 10, and given = codes marked sponsored', async () => {
    await buy('cs_church_1', 12); // 12 paid by a church
    await keep('service_role', () => client.query("select public.create_gift_code('cs_gift_1', null, null)")); // 1 gift
    await client.query("insert into public.subscriptions (user_id, status, plan) values ($1, 'active', 'yearly')", [B]); // 1 paid member
    await keep(ADMIN, () => client.query("select public.create_church_codes('Sponsored, December', 2, '2099-01-01', true)"));
    await keep(ADMIN, () => client.query("select public.create_church_codes('Hope Church', 4, '2099-01-01', false)"));
    const row = (await keep(ADMIN, () => client.query('select * from public.admin_sponsorship()'))).rows[0];
    expect(row).toEqual({ paid: 14, earned: 1, given: 2 });
  });

  it('church moms never get founding pricing; gift moms are not affected', async () => {
    const b = await buy();
    await redeem(A, b.codes[0]);
    const had = async (u: string) => (await asServer(client, () => client.query('select public.had_church_year($1) as h', [u]))).rows[0].h;
    expect(await had(A)).toBe(true);
    const g = await keep('service_role', async () => (await client.query("select public.create_gift_code('cs_gift_2', null, null) as c")).rows[0].c as string);
    await redeem(B, g);
    expect(await had(B)).toBe(false);
    // Church years never take a founding place (that counts paid subscriptions only).
    expect((await client.query('select public.founding_spots_left() as n')).rows[0].n).toBe(500);
  });

  it('the year-ending email list: church years ending within 14 days, email updates on, not a paying member, once', async () => {
    const b = await buy();
    await redeem(A, b.codes[0]);
    await redeem(B, b.codes[1]);
    const due = async () => (await asServer(client, () => client.query('select user_id, email, church_name from public.church_years_ending()'))).rows;
    expect(await due()).toEqual([]); // a whole year left
    await client.query("update public.code_memberships set ends_at = now() + interval '10 days'");
    expect(await due()).toEqual([]); // nobody said yes to email updates yet
    await client.query('update public.profiles set email_updates_at = now() where id = any($1)', [[A, B]]);
    await client.query("insert into public.subscriptions (user_id, status, plan) values ($1, 'active', 'yearly')", [B]); // B already joined
    expect(await due()).toEqual([{ user_id: A, email: 'a@example.com', church_name: 'Grace Chapel' }]);
    await keep('service_role', () => client.query('select public.mark_church_year_emailed($1)', [A]));
    expect(await due()).toEqual([]);
    // Ended years are not emailed.
    await client.query("update public.code_memberships set ending_emailed_at = null, ends_at = now() - interval '1 day'");
    expect(await due()).toEqual([]);
  });

  it('a hand-made gift year is never on the year-ending list', async () => {
    const g = await keep('service_role', async () => (await client.query("select public.create_gift_code('cs_gift_3', null, null) as c")).rows[0].c as string);
    await redeem(A, g);
    await client.query("update public.code_memberships set ends_at = now() + interval '5 days'");
    await client.query('update public.profiles set email_updates_at = now() where id = $1', [A]);
    expect((await asServer(client, () => client.query('select * from public.church_years_ending()'))).rows).toEqual([]);
  });
});
