// Milestone 10: Barbara's admin area (verse review, AI quality with names hidden, metrics) and account deletion.
// Loaded by rls.test.ts.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import pg from 'pg';
import { DATABASE_URL, asServer, asUser, createUser, resetDatabase } from './db';

const ADMIN = '00000000-0000-4000-8000-0000000000ad';
const A = '00000000-0000-4000-8000-00000000000a';
const run = DATABASE_URL ? describe : describe.skip;

run('admin area and account deletion', () => {
  const client = new pg.Client({ connectionString: DATABASE_URL });
  const prayer = (user: string, date: string, text: string, rating: number | null, note: string | null, source = 'ai') =>
    client.query(
      "insert into public.prayers (user_id, prayer_date, categories, verse_category, verse_ref, prayer, step, source, rating, rating_note) values ($1, $2, '{fear}', 'fear', 'Psalm 4:8', $3, 'Hug Ruthie and Sam tonight.', $4, $5, $6)",
      [user, date, text, source, rating, note],
    );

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
    await client.query("update public.profiles set first_name = 'Ruth', children_names = '{Sam, Ruthie, Jo}' where id = $1", [A]);
  });

  it('only Barbara removes verses and approves categories; every mom and the server can read the list', async () => {
    await expect(asUser(client, A, () => client.query("select public.admin_set_verse('fear', 'Psalm 4:8', true)"))).rejects.toThrow(/not allowed/);
    await expect(asUser(client, A, () => client.query("insert into public.verse_removals values ('fear', 'Psalm 4:8')"))).rejects.toThrow(
      /permission denied/,
    );
    await client.query('begin');
    await client.query('set local role authenticated');
    await client.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: ADMIN, role: 'authenticated' })]);
    await client.query("select public.admin_set_verse('fear', 'Psalm 4:8', true)");
    await client.query("select public.admin_set_verse('fear', 'Psalm 23:4', true)");
    await client.query("select public.admin_set_verse('fear', 'Psalm 23:4', false)");
    await client.query("select public.admin_approve_category('fear', true)");
    await client.query('commit');
    expect((await asUser(client, A, () => client.query('select category, ref from public.verse_removals'))).rows).toEqual([
      { category: 'fear', ref: 'Psalm 4:8' },
    ]);
    expect((await asUser(client, A, () => client.query('select category from public.verse_category_approvals'))).rows).toEqual([{ category: 'fear' }]);
    expect((await asServer(client, () => client.query('select ref from public.verse_removals'))).rows).toEqual([{ ref: 'Psalm 4:8' }]);
    await expect(asUser(client, null, () => client.query('select * from public.verse_removals'))).rejects.toThrow(/permission denied/);
  });

  it('only Barbara approves verses with their line; every mom and the server read the approvals', async () => {
    const items = JSON.stringify([
      { ref: 'Psalm 23:1', note: 'David, once a shepherd himself, calls God his shepherd.' },
      { ref: 'Psalm 4:8', note: 'An evening prayer.' },
    ]);
    await expect(asUser(client, A, () => client.query('select public.admin_approve_verses($1)', [items]))).rejects.toThrow(/not allowed/);
    await expect(asUser(client, A, () => client.query("insert into public.verse_approvals (ref) values ('Psalm 4:8')"))).rejects.toThrow(
      /permission denied/,
    );
    await expect(asUser(client, null, () => client.query('select public.admin_approve_verses($1)', [items]))).rejects.toThrow(/permission denied/);
    await client.query('begin');
    await client.query('set local role authenticated');
    await client.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: ADMIN, role: 'authenticated' })]);
    await client.query('select public.admin_approve_verses($1)', [items]);
    await client.query('select public.admin_approve_verses($1)', [JSON.stringify([{ ref: 'Psalm 4:8', note: 'A new line.' }])]);
    await client.query("select public.admin_unapprove_verse('Psalm 23:1')");
    await client.query('commit');
    expect((await asUser(client, A, () => client.query('select ref, note from public.verse_approvals'))).rows).toEqual([
      { ref: 'Psalm 4:8', note: 'A new line.' },
    ]);
    expect((await asServer(client, () => client.query('select ref from public.verse_approvals'))).rows).toEqual([{ ref: 'Psalm 4:8' }]);
    await expect(asServer(client, () => client.query("delete from public.verse_approvals where ref = 'Psalm 4:8'"))).rejects.toThrow(/permission denied/);
    await expect(asUser(client, A, () => client.query("update public.verse_approvals set note = 'x'"))).rejects.toThrow(/permission denied/);
    await expect(asUser(client, null, () => client.query('select * from public.verse_approvals'))).rejects.toThrow(/permission denied/);
  });

  it('the AI sample hides her name and her children’s names, and never says whose it is', async () => {
    await prayer(A, '2026-12-05', 'Lord, help me with Sam and Ruthie today. Thank You for the truth of Your word, Lord. Amen.', 1, null);
    await prayer(A, '2026-12-04', 'Lord, a pre-written prayer for Ruth, steady and kind, every day of this week. Amen.', null, null, 'fallback');
    await expect(asUser(client, A, () => client.query('select * from public.admin_ai_sample()'))).rejects.toThrow(/not allowed/);
    const rows = (await asUser(client, ADMIN, () => client.query('select * from public.admin_ai_sample()'))).rows;
    expect(rows).toHaveLength(1); // AI prayers only
    expect(rows[0].prayer).toBe('Lord, help me with [name] and [name] today. Thank You for the truth of Your word, Lord. Amen.');
    expect(rows[0].step).toBe('Hug [name] and [name] tonight.');
    expect(Object.keys(rows[0])).not.toContain('user_id');
  });

  it('“Not quite” shows every thumbs down with her note, names hidden', async () => {
    await prayer(A, '2026-12-05', 'Lord, help me today with all that is in front of me, and with RUTH’s own heart. Amen.', -1, 'Too long for Jo’s bedtime.');
    await prayer(A, '2026-12-06', 'Lord, thank You for this morning and for every good thing You gave today. Amen.', 1, null);
    const rows = (await asUser(client, ADMIN, () => client.query('select * from public.admin_not_quite()'))).rows;
    expect(rows).toHaveLength(1);
    expect(rows[0].prayer).toContain('[name]’s own heart');
    expect(rows[0].rating_note).toBe('Too long for [name]’s bedtime.');
    await expect(asUser(client, A, () => client.query('select * from public.admin_not_quite()'))).rejects.toThrow(/not allowed/);
  });

  it('metrics are counts, for Barbara only', async () => {
    await client.query("insert into public.subscriptions (user_id, status, plan, had_trial) values ($1, 'active', 'yearly', true)", [A]);
    const m = (await asUser(client, ADMIN, () => client.query('select public.admin_metrics() as m'))).rows[0].m;
    expect(m).toMatchObject({ signups_total: 2, paying_yearly: 1, paying_monthly: 0, trials_started: 1, gifts_sold: 0 });
    await expect(asUser(client, A, () => client.query('select public.admin_metrics()'))).rejects.toThrow(/not allowed/);
  });

  it('paywall counts are anonymous: a phone counts views only, the server counts checkouts and payments, Barbara reads', async () => {
    await asUser(client, A, () => client.query('select public.count_paywall_view()'));
    await client.query('select public.count_paywall_view()');
    await asServer(client, () => client.query("select public.count_paywall_server('checkout', 'founding')"));
    await client.query("select public.count_paywall_server('checkout', 'founding')");
    await client.query("select public.count_paywall_server('paid', 'monthly')");
    const cols = (await client.query("select column_name from information_schema.columns where table_schema = 'public' and table_name = 'paywall_counts' order by 1")).rows.map((r) => r.column_name);
    expect(cols).toEqual(['count', 'event', 'month', 'plan']); // no user id
    const rows = (await asUser(client, ADMIN, () => client.query('select event, plan, count from public.admin_paywall() order by event, plan'))).rows;
    expect(rows).toEqual([
      { event: 'checkout', plan: 'founding', count: 1 },
      { event: 'paid', plan: 'monthly', count: 1 },
      { event: 'view', plan: 'none', count: 1 },
    ]);
    // A phone can't count a checkout or a payment, or read or change the counts.
    await expect(asUser(client, A, () => client.query("select public.count_paywall_server('paid', 'yearly')"))).rejects.toThrow(/permission denied/);
    await expect(asUser(client, A, () => client.query("select public.add_paywall_count('paid', 'yearly')"))).rejects.toThrow(/permission denied/);
    await expect(asUser(client, A, () => client.query('select * from public.paywall_counts'))).rejects.toThrow(/permission denied/);
    await expect(asUser(client, A, () => client.query('select * from public.admin_paywall()'))).rejects.toThrow(/not allowed/);
    await expect(asUser(client, null, () => client.query('select public.count_paywall_view()'))).rejects.toThrow(/permission denied/);
    await expect(asServer(client, () => client.query("select public.count_paywall_server('view', 'none')"))).rejects.toThrow(/bad count/);
  });

  it('founding alerts: one at 450 and one at 500, each once, to the admins’ emails, server only', async () => {
    const addFounding = async (from: number, to: number) => {
      await client.query(
        `insert into auth.users (id, email) select ('00000000-0000-4000-9000-' || lpad(n::text, 12, '0'))::uuid, 'm' || n || '@example.com'
         from generate_series($1::int, $2::int) n`,
        [from, to],
      );
      await client.query(
        `insert into public.subscriptions (user_id, status, plan)
         select ('00000000-0000-4000-9000-' || lpad(n::text, 12, '0'))::uuid, 'active', 'founding' from generate_series($1::int, $2::int) n`,
        [from, to],
      );
    };
    const claim = async () => (await asServer(client, () => client.query('select public.claim_founding_alert() as a'))).rows[0].a;
    const claimKept = async () => (await client.query('select public.claim_founding_alert() as a')).rows[0].a;

    await addFounding(1, 449);
    expect(await claimKept()).toBeNull();
    await addFounding(450, 450);
    expect(await claim()).toEqual({ threshold: 450, members: 450, emails: ['admin@example.com'] }); // allowed as the server
    expect(await claimKept()).toEqual({ threshold: 450, members: 450, emails: ['admin@example.com'] });
    expect(await claimKept()).toBeNull(); // sent once

    // The email failed: released, so it is tried again.
    await client.query('select public.release_founding_alert(450)');
    expect((await claimKept())?.threshold).toBe(450);

    await addFounding(451, 500);
    expect(await claimKept()).toEqual({ threshold: 500, members: 500, emails: ['admin@example.com'] });
    expect(await claimKept()).toBeNull();

    await expect(asUser(client, A, () => client.query('select public.claim_founding_alert()'))).rejects.toThrow(/permission denied/);
    await expect(asUser(client, ADMIN, () => client.query('select public.release_founding_alert(500)'))).rejects.toThrow(/permission denied/);
    await expect(asUser(client, A, () => client.query('select * from public.founding_alerts'))).rejects.toThrow(/permission denied/);
  });

  it('founding 500 counts paid members only: trials take no spot, a paid spot is never reopened (Barbara, 2026-12-09)', async () => {
    const ids = [1, 2, 3, 4].map((n) => `00000000-0000-4000-9100-${String(n).padStart(12, '0')}`);
    for (const [i, id] of ids.entries()) await client.query('insert into auth.users (id, email) values ($1, $2)', [id, `f${i}@example.com`]);
    const left = async () => (await client.query('select public.founding_spots_left() as n')).rows[0].n;
    const upsert = (id: string, status: string, extra = '') =>
      client.query(
        `insert into public.subscriptions (user_id, status, plan) values ($1, $2, 'founding')
         on conflict (user_id) do update set status = excluded.status ${extra}`,
        [id, status],
      );
    // The webhook writes as service_role (checked once; asServer rolls back), then the state is built up.
    await asServer(client, () => upsert(ids[0], 'active'));
    const save = (id: string, status: string, extra = '') => upsert(id, status, extra);
    const paidAt = async (id: string) => (await client.query('select paid_at from public.subscriptions where user_id = $1', [id])).rows[0].paid_at;

    await save(ids[0], 'trialing');
    await save(ids[1], 'trialing');
    expect(await left()).toBe(500); // trials take no spot
    expect(await paidAt(ids[0])).toBeNull();

    await save(ids[0], 'active'); // her trial converted: first payment
    expect(await paidAt(ids[0])).not.toBeNull();
    expect(await left()).toBe(499);

    await save(ids[1], 'canceled'); // trial ended without paying: still no spot
    expect(await left()).toBe(499);

    await save(ids[0], 'past_due');
    await save(ids[0], 'canceled', ', paid_at = null'); // the webhook can never clear it
    expect(await paidAt(ids[0])).not.toBeNull();
    expect(await left()).toBe(499); // a paid spot is not reopened

    await save(ids[2], 'past_due'); // first payment failed after the trial: not paid
    expect(await left()).toBe(499);
    await save(ids[3], 'active'); // paid at once (no trial)
    expect(await left()).toBe(498);
  });

  it('deleting her account removes everything she has: every table that holds her id goes with her', async () => {
    // Every column in public that points at a user must be removed (or emptied) with the account.
    const fks = (
      await client.query(`
        select c.conrelid::regclass::text as tbl, c.confdeltype as rule
        from pg_constraint c
        where c.contype = 'f' and c.confrelid = 'auth.users'::regclass`)
    ).rows as { tbl: string; rule: string }[];
    const allowedSetNull = ['membership_codes', 'code_batches'];
    for (const fk of fks) {
      const name = fk.tbl.replace(/^public\./, '');
      expect([fk.rule, name]).toEqual([allowedSetNull.includes(name) ? 'n' : 'c', name]);
    }
    // And no public table keeps a user_id without such a link.
    const userCols = (
      await client.query(`
        select table_name from information_schema.columns
        where table_schema = 'public' and column_name = 'user_id'`)
    ).rows.map((r: { table_name: string }) => r.table_name);
    const linked = fks.map((f) => f.tbl.replace(/^public\./, ''));
    for (const t of userCols) expect(linked).toContain(t);

    await prayer(A, '2026-12-05', 'Lord, help me today with all that is in front of me, and with my own heart. Amen.', null, null);
    await client.query('delete from auth.users where id = $1', [A]);
    for (const t of userCols) {
      expect([t, (await client.query(`select count(*)::int as n from public.${t} where user_id = $1`, [A])).rows[0].n]).toEqual([t, 0]);
    }
    expect((await client.query('select count(*)::int as n from public.profiles where id = $1', [A])).rows[0].n).toBe(0);
  });
});
