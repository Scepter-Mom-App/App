// Cancellation flow (Barbara, 2026-12-09): the email when she cancels, MailerLite groups (never re-adding anyone who
// unsubscribed), moving back when she rejoins, the sign-in email box and her answer to the one question.
import { describe, expect, it, vi } from 'vitest';
import Stripe from 'stripe';
import {
  accessUntil,
  afterMembershipChange,
  cancelEmail,
  membershipMoment,
  sha256Hex,
  type CancelStore,
  type Cancellation,
  type Contact,
} from '../functions/_shared/cancellation.ts';
import { GROUPS, mailerLite, type MailingList } from '../functions/_shared/mailerlite.ts';
import { handleEmail, type EmailStore } from '../functions/_shared/emailRequest.ts';
import { handleStripeWebhook, type BillingStore, type SubscriptionRow } from '../functions/_shared/billing.ts';
import type { Email } from '../functions/_shared/gifts.ts';

const USER = 'user-1';
const EMAIL = 'mom@example.com';
const APP = 'https://app.scepter.mom/';
const NOW = new Date('2026-12-10T15:00:00Z');
const PERIOD_END = '2027-01-04T15:00:00.000Z';

const row = (over: Partial<SubscriptionRow> = {}): SubscriptionRow => ({
  user_id: USER,
  stripe_customer_id: 'cus_1',
  stripe_subscription_id: 'sub_1',
  plan: 'yearly',
  status: 'active',
  trial_end: null,
  current_period_end: PERIOD_END,
  cancel_at_period_end: false,
  had_trial: true,
  ...over,
});
const sub = (over: Partial<Stripe.Subscription> = {}) =>
  ({ id: 'sub_1', status: 'active', cancel_at_period_end: false, cancel_at: null, ended_at: null, ...over }) as Stripe.Subscription;

function memoryCancels(contact: Contact = { email: EMAIL, first_name: 'Ruth', timezone: 'America/Chicago' }) {
  const rows: (Cancellation & { token_hash?: string })[] = [];
  const store: CancelStore = {
    open: async (u) => rows.find((r) => r.user_id === u && !r.rejoined_at) ?? null,
    create: async (c) => {
      if (rows.some((r) => r.user_id === c.user_id && !r.rejoined_at)) return null;
      const made = { id: `c${rows.length + 1}`, emailed_at: null, list_synced_at: null, rejoined_at: null, rejoin_synced_at: null, ...c };
      rows.push(made);
      return made;
    },
    update: async (id, f) => {
      Object.assign(rows.find((r) => r.id === id)!, f);
    },
    claimEmail: async (id, hash, at) => {
      await Promise.resolve(); // like the database: another delivery may run in between
      const r = rows.find((x) => x.id === id)!;
      if (r.emailed_at) return false;
      Object.assign(r, { emailed_at: at, token_hash: hash });
      return true;
    },
    releaseEmail: async (id) => {
      rows.find((r) => r.id === id)!.emailed_at = null;
    },
    closeOpen: async (u) => {
      for (const r of rows) if (r.user_id === u && !r.rejoined_at) r.rejoined_at = NOW.toISOString();
    },
    unsyncedRejoin: async (u) => rows.find((r) => r.user_id === u && r.rejoined_at && !r.rejoin_synced_at) ?? null,
    contact: async () => contact,
  };
  return { store, rows };
}

const fakeList = () => ({
  subscribe: vi.fn<MailingList['subscribe']>(async () => 'added'),
  toCanceled: vi.fn<MailingList['toCanceled']>(async () => true),
  toMembers: vi.fn<MailingList['toMembers']>(async () => true),
});

describe('what a subscription change means', () => {
  it('canceling, ended, live', () => {
    expect(membershipMoment(sub({ cancel_at_period_end: true }))).toBe('canceling');
    expect(membershipMoment(sub({ status: 'trialing', cancel_at: 1_800_000_000 }))).toBe('canceling');
    expect(membershipMoment(sub({ status: 'canceled' }))).toBe('ended');
    expect(membershipMoment(sub())).toBe('live');
    expect(membershipMoment(sub({ status: 'trialing' }))).toBe('live');
    expect(membershipMoment(sub({ status: 'past_due' }))).toBe('other');
    expect(membershipMoment(sub({ status: 'incomplete' }))).toBe('other');
  });

  it('her access ends at the cancel date, else the end of her paid period or trial', () => {
    expect(accessUntil(sub({ cancel_at: 1_800_000_000 }), row(), NOW)).toBe(new Date(1_800_000_000_000).toISOString());
    expect(accessUntil(sub({ cancel_at_period_end: true }), row(), NOW)).toBe(PERIOD_END);
    expect(accessUntil(sub({ status: 'canceled', ended_at: 1_790_000_000 }), row(), NOW)).toBe(new Date(1_790_000_000_000).toISOString());
  });
});

describe('the cancellation email', () => {
  const mail = (over: Partial<Parameters<typeof cancelEmail>[0]> = {}) =>
    cancelEmail({ firstName: 'Ruth', accessUntil: PERIOD_END, timezone: 'America/Chicago', plan: 'yearly', appUrl: APP, token: 'abc123', now: NOW, ...over });

  it('says when her access ends, that her journal stays, how to rejoin, and asks the one optional question', () => {
    const m = mail();
    expect(m.subject).toBe('Your Scepter membership is canceled');
    expect(m.text).toContain('Hi Ruth,');
    expect(m.text).toContain('You have full access until January 4, 2027.');
    expect(m.text).toContain('Your journal stays saved. After that day it becomes read-only');
    expect(m.text).toContain(`${APP}join`);
    expect(m.html).toContain(`href="${APP}join"`);
    expect(m.text.trim().endsWith('With you,\nBarbara\nFounder, Scepter')).toBe(true);
    expect(m.html).toContain('With you,<br>Barbara<br>Founder, Scepter');
    expect(m.text).toContain('what could we have done better?');
    expect(m.text).toContain(`${APP}feedback?c=abc123`);
    expect(m.html).toContain('What could we have done better?');
    expect(m.html).toContain(`${APP}feedback?c=abc123`);
    expect(m.text).not.toMatch(/founding/i);
  });

  it('is short and warm, with no guilt and no price talk', () => {
    const t = mail({ plan: 'founding' }).text;
    expect(t.split(/\s+/).length).toBeLessThan(110);
    expect(t).not.toMatch(/sorry to see|miss you|lose|\$|founding/i);
  });

  it('when it has already ended, says so', () => {
    const m = mail({ accessUntil: NOW.toISOString() });
    expect(m.subject).toBe('Your Scepter membership has ended');
    expect(m.text).not.toContain('until');
    expect(m.text).toContain('It is now read-only');
  });

  it('never uses words we keep out of her messages', () => {
    const all = `${mail().text} ${mail({ plan: 'founding' }).html}`;
    expect(all).not.toMatch(/crisis|concerning|flagged|detected|therap|counsel|streak|missed/i);
  });

  it('escapes her name in the HTML', () => {
    expect(mail({ firstName: '<b>Ruth</b>' }).html).toContain('&lt;b&gt;Ruth&lt;/b&gt;');
  });
});

describe('after a membership change', () => {
  const deps = (m = memoryCancels(), list: MailingList | undefined = fakeList(), sendEmail = vi.fn(async (_e: Email) => {})) => ({
    store: m.store,
    list,
    sendEmail,
    appUrl: APP,
    now: () => NOW,
    newToken: () => 'a'.repeat(48),
  });

  it('she cancels: one email right away, and MailerLite moves her to "Canceled members"', async () => {
    const m = memoryCancels();
    const d = deps(m);
    const change = { sub: sub({ cancel_at_period_end: true }), row: row({ cancel_at_period_end: true }), existing: row(), fromCheckout: false };
    await afterMembershipChange(d, change);
    expect(d.sendEmail).toHaveBeenCalledTimes(1);
    expect(d.sendEmail.mock.calls[0][0]).toMatchObject({ to: EMAIL, subject: 'Your Scepter membership is canceled' });
    expect((d.sendEmail.mock.calls[0][0] as { text: string }).text).toContain(`feedback?c=${'a'.repeat(48)}`);
    expect(d.list!.toCanceled).toHaveBeenCalledWith(EMAIL);
    expect(m.rows).toHaveLength(1);
    expect(m.rows[0]).toMatchObject({ plan: 'yearly', access_until: PERIOD_END, emailed_at: NOW.toISOString(), list_synced_at: NOW.toISOString() });
    // Only the hash of the link's secret is stored.
    expect(m.rows[0].token_hash).toBe(await sha256Hex('a'.repeat(48)));

    // Stripe sends the news again, then the membership ends: no second email.
    await afterMembershipChange(d, change);
    await afterMembershipChange(d, { ...change, sub: sub({ status: 'canceled', ended_at: 1_799_000_000 }), existing: row({ cancel_at_period_end: true }) });
    expect(d.sendEmail).toHaveBeenCalledTimes(1);
    expect(d.list!.toCanceled).toHaveBeenCalledTimes(1);
    expect(m.rows).toHaveLength(1);
  });

  it('the same news delivered twice at the same moment: one email, and its link is the one saved', async () => {
    const m = memoryCancels();
    let n = 0;
    const d = { ...deps(m), newToken: () => String(++n).repeat(48) };
    const change = { sub: sub({ cancel_at_period_end: true }), row: row(), existing: row(), fromCheckout: false };
    await Promise.all([afterMembershipChange(d, change), afterMembershipChange(d, change), afterMembershipChange(d, change)]);
    expect(d.sendEmail).toHaveBeenCalledTimes(1);
    const text = (d.sendEmail.mock.calls[0][0] as { text: string }).text;
    const token = /feedback\?c=([0-9a-f]+)/.exec(text)![1];
    expect(m.rows[0].token_hash).toBe(await sha256Hex(token));
  });

  it('a failed email throws (Stripe tries again) and is sent on the retry; MailerLite is not repeated', async () => {
    const m = memoryCancels();
    const send = vi.fn().mockRejectedValueOnce(new Error('email not sent (500)')).mockResolvedValue(undefined);
    const d = deps(m, fakeList(), send);
    const change = { sub: sub({ cancel_at_period_end: true }), row: row(), existing: row(), fromCheckout: false };
    await expect(afterMembershipChange(d, change)).rejects.toThrow(/email not sent/);
    expect(m.rows[0].emailed_at).toBeNull();
    await afterMembershipChange(d, change);
    expect(send).toHaveBeenCalledTimes(2);
    expect(m.rows[0].emailed_at).toBe(NOW.toISOString());
    expect(d.list!.toCanceled).toHaveBeenCalledTimes(1);
  });

  it('a MailerLite problem never stops the email, and is tried again on her next change', async () => {
    const m = memoryCancels();
    const list = fakeList();
    list.toCanceled.mockRejectedValueOnce(new Error('MailerLite add to group failed (500)'));
    const d = deps(m, list);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const change = { sub: sub({ cancel_at_period_end: true }), row: row(), existing: row(), fromCheckout: false };
    await afterMembershipChange(d, change);
    expect(d.sendEmail).toHaveBeenCalledTimes(1);
    expect(m.rows[0].list_synced_at).toBeNull();
    await afterMembershipChange(d, change);
    expect(list.toCanceled).toHaveBeenCalledTimes(2);
    expect(m.rows[0].list_synced_at).toBe(NOW.toISOString());
    expect(d.sendEmail).toHaveBeenCalledTimes(1);
  });

  it('she rejoins: back to "Members", out of "Canceled members", once', async () => {
    const m = memoryCancels();
    const d = deps(m);
    await afterMembershipChange(d, { sub: sub({ cancel_at_period_end: true }), row: row(), existing: row(), fromCheckout: false });
    // She tapped "Renew" in the portal before the end.
    await afterMembershipChange(d, { sub: sub(), row: row(), existing: row({ cancel_at_period_end: true }), fromCheckout: false });
    expect(d.list!.toMembers).toHaveBeenCalledWith(EMAIL);
    expect(m.rows[0].rejoined_at).not.toBeNull();
    expect(m.rows[0].rejoin_synced_at).not.toBeNull();
    // Renewals afterwards change nothing.
    await afterMembershipChange(d, { sub: sub(), row: row(), existing: row(), fromCheckout: false });
    expect(d.list!.toMembers).toHaveBeenCalledTimes(1);
    // A later cancellation is new news: a new email.
    await afterMembershipChange(d, { sub: sub({ cancel_at_period_end: true }), row: row(), existing: row(), fromCheckout: false });
    expect(d.sendEmail).toHaveBeenCalledTimes(2);
    expect(m.rows).toHaveLength(2);
  });

  it('she rejoins with a new checkout after the old membership ended', async () => {
    const m = memoryCancels();
    const d = deps(m);
    await afterMembershipChange(d, { sub: sub({ status: 'canceled' }), row: row({ status: 'canceled' }), existing: row(), fromCheckout: false });
    await afterMembershipChange(d, {
      sub: sub({ id: 'sub_2', status: 'trialing' }),
      row: row({ stripe_subscription_id: 'sub_2', status: 'trialing' }),
      existing: row({ status: 'canceled' }),
      fromCheckout: true,
    });
    expect(d.list!.toMembers).toHaveBeenCalledTimes(1);
    // The old membership's late "ended" news doesn't count as canceling the new one.
    await afterMembershipChange(d, {
      sub: sub({ id: 'sub_1', status: 'canceled' }),
      row: row({ status: 'canceled' }),
      existing: row({ stripe_subscription_id: 'sub_2', status: 'trialing' }),
      fromCheckout: false,
    });
    expect(d.sendEmail).toHaveBeenCalledTimes(1);
  });

  it('a brand-new member (who gets our emails) joins "Members"; ordinary renewals do nothing', async () => {
    const d = deps();
    await afterMembershipChange(d, { sub: sub({ status: 'trialing' }), row: row(), existing: null, fromCheckout: true });
    expect(d.list!.toMembers).toHaveBeenCalledTimes(1);
    await afterMembershipChange(d, { sub: sub(), row: row(), existing: row(), fromCheckout: false });
    expect(d.list!.toMembers).toHaveBeenCalledTimes(1);
    expect(d.sendEmail).not.toHaveBeenCalled();
  });

  it('she ticked the email box: added to the list first (if she is not on it), then to "Members"', async () => {
    const d = deps(memoryCancels({ email: EMAIL, first_name: 'Ruth', timezone: null, email_updates: true }));
    await afterMembershipChange(d, { sub: sub({ status: 'trialing' }), row: row(), existing: null, fromCheckout: true });
    expect(d.list!.subscribe).toHaveBeenCalledWith(EMAIL, 'Ruth');
    expect(d.list!.toMembers).toHaveBeenCalledWith(EMAIL);
    // Without the box ticked she is not added; only someone already getting our emails moves.
    const n = deps();
    await afterMembershipChange(n, { sub: sub({ status: 'trialing' }), row: row(), existing: null, fromCheckout: true });
    expect(n.list!.subscribe).not.toHaveBeenCalled();
  });

  it('a MailerLite failure never stops the cancellation email, and is tried again on her next change', async () => {
    const m = memoryCancels();
    const d = deps(m);
    (d.list!.toCanceled as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error('MailerLite add to group failed (500)'));
    await afterMembershipChange(d, { sub: sub({ cancel_at_period_end: true }), row: row(), existing: row(), fromCheckout: false });
    expect(d.sendEmail).toHaveBeenCalledTimes(1);
    expect(m.rows[0].list_synced_at).toBeNull();
    await afterMembershipChange(d, { sub: sub({ status: 'canceled' }), row: row({ status: 'canceled' }), existing: row(), fromCheckout: false });
    expect(d.list!.toCanceled).toHaveBeenCalledTimes(2);
    expect(m.rows[0].list_synced_at).not.toBeNull();
    expect(d.sendEmail).toHaveBeenCalledTimes(1);
  });

  it('without the MailerLite key the email still goes; without an email address nothing is sent', async () => {
    const d = deps(memoryCancels(), undefined);
    await afterMembershipChange(d, { sub: sub({ cancel_at_period_end: true }), row: row(), existing: row(), fromCheckout: false });
    expect(d.sendEmail).toHaveBeenCalledTimes(1);
    const none = deps(memoryCancels({ email: null, first_name: null, timezone: null }));
    await afterMembershipChange(none, { sub: sub({ cancel_at_period_end: true }), row: row(), existing: row(), fromCheckout: false });
    expect(none.sendEmail).not.toHaveBeenCalled();
  });
});

describe('MailerLite: never re-add anyone who unsubscribed', () => {
  type Call = { method: string; path: string; body?: unknown };
  const M = GROUPS.members;
  const C = GROUPS.canceled;
  function fakeMailerLite(subscriber: { id: string; status: string } | null, fail: number[] = []) {
    const calls: Call[] = [];
    const fetchFn = vi.fn(async (url: string, init: RequestInit) => {
      const path = url.replace('https://connect.mailerlite.com/api', '');
      const method = init.method ?? 'GET';
      calls.push({ method, path, body: init.body ? JSON.parse(String(init.body)) : undefined });
      const status = fail.shift();
      if (status === 0) throw new TypeError('network down');
      if (status) return new Response('{}', { status });
      const reply = (status: number, body?: unknown) => new Response(body === undefined ? null : JSON.stringify(body), { status });
      if (method === 'GET' && path.startsWith('/subscribers/')) return subscriber ? reply(200, { data: subscriber }) : reply(404, { message: 'not found' });
      if (method === 'DELETE') return reply(204);
      return reply(200, { data: { id: 's1' } });
    });
    const waits: number[] = [];
    return { list: mailerLite('ml_key', fetchFn as unknown as typeof fetch, async (ms) => void waits.push(ms)), calls, fetchFn, waits };
  }
  const writes = (calls: Call[]) => calls.filter((c) => c.method !== 'GET');

  it('cancel: an active subscriber moves to "Canceled members" and out of "Members"', async () => {
    const f = fakeMailerLite({ id: 's1', status: 'active' });
    expect(await f.list.toCanceled(EMAIL)).toBe(true);
    expect(writes(f.calls)).toEqual([
      { method: 'POST', path: `/subscribers/s1/groups/${C}`, body: undefined },
      { method: 'DELETE', path: `/subscribers/s1/groups/${M}`, body: undefined },
    ]);
    expect(f.fetchFn.mock.calls[0][1].headers).toMatchObject({ Authorization: 'Bearer ml_key' });
  });

  it('cancel: someone who unsubscribed, or was never on the list, is left alone', async () => {
    for (const s of [{ id: 's1', status: 'unsubscribed' }, { id: 's1', status: 'bounced' }, null]) {
      const f = fakeMailerLite(s);
      expect(await f.list.toCanceled(EMAIL)).toBe(false);
      expect(writes(f.calls)).toEqual([]);
    }
  });

  it('rejoin: an active subscriber moves back to "Members"; an unsubscribed one is left alone', async () => {
    const f = fakeMailerLite({ id: 's1', status: 'active' });
    expect(await f.list.toMembers(EMAIL)).toBe(true);
    expect(writes(f.calls)).toEqual([
      { method: 'POST', path: `/subscribers/s1/groups/${M}`, body: undefined },
      { method: 'DELETE', path: `/subscribers/s1/groups/${C}`, body: undefined },
    ]);
    const u = fakeMailerLite({ id: 's1', status: 'unsubscribed' });
    expect(await u.list.toMembers(EMAIL)).toBe(false);
    expect(writes(u.calls)).toEqual([]);
  });

  it('sign-in box: new on the list → added to "Members"; already subscribed → joins "Members"; unsubscribed → untouched', async () => {
    const n = fakeMailerLite(null);
    expect(await n.list.subscribe(EMAIL, 'Ruth')).toBe('added');
    expect(writes(n.calls)).toEqual([
      { method: 'POST', path: '/subscribers', body: { email: EMAIL, fields: { name: 'Ruth' }, groups: [M], status: 'active' } },
    ]);
    const a = fakeMailerLite({ id: 's1', status: 'active' });
    expect(await a.list.subscribe(EMAIL, null)).toBe('updated');
    expect(writes(a.calls)).toEqual([{ method: 'POST', path: `/subscribers/s1/groups/${M}`, body: undefined }]);
    const u = fakeMailerLite({ id: 's1', status: 'unsubscribed' });
    expect(await u.list.subscribe(EMAIL, 'Ruth')).toBe('unsubscribed');
    expect(writes(u.calls)).toEqual([]);
  });

  it('uses Barbara\'s two group ids', () => {
    expect(GROUPS).toEqual({ members: '206410175007950434', canceled: '206410416071377975' });
  });

  it('tries a failed call again (no answer, too many requests, server error), a moment apart', async () => {
    const f = fakeMailerLite({ id: 's1', status: 'active' }, [0, 429]);
    expect(await f.list.toCanceled(EMAIL)).toBe(true);
    expect(f.calls.filter((c) => c.method === 'GET')).toHaveLength(3);
    expect(f.waits).toEqual([500, 1000]);
    // A refusal that won't change (401) is not tried again.
    const r = fakeMailerLite({ id: 's1', status: 'active' }, [401]);
    await expect(r.list.toCanceled(EMAIL)).rejects.toThrow(/\(401\)/);
    expect(r.calls).toHaveLength(1);
  });

  it('gives up after three tries, and keeps her email out of error messages', async () => {
    const f = fakeMailerLite({ id: 's1', status: 'active' }, [500, 500, 500]);
    const e = await f.list.toCanceled(EMAIL).catch((x: Error) => x);
    expect(String(e)).toMatch(/MailerLite find subscriber failed \(500\)/);
    expect(String(e)).not.toContain(EMAIL);
    expect(f.calls).toHaveLength(3);
  });
});

describe('function email', () => {
  const TOKEN = 'b'.repeat(48);
  function emailStore(over: Partial<EmailStore> = {}, cancellationAt = '2026-12-01T00:00:00Z') {
    const saved: { id: string; answer: string; contactOk: boolean }[] = [];
    let consent: string | null = null;
    const store: EmailStore = {
      userFromToken: async (t) => (t === 'good' ? { id: USER, email: EMAIL } : null),
      agree: vi.fn(async () => {
        consent ??= NOW.toISOString();
      }),
      profile: async () => ({ first_name: 'Ruth', email_updates_at: consent }),
      cancellationByToken: async (hash) => (hash === (await sha256Hex(TOKEN)) ? { id: 'c1', created_at: cancellationAt } : null),
      saveFeedback: vi.fn(async (id, answer, contactOk) => {
        saved.push({ id, answer, contactOk });
      }),
      ...over,
    };
    return { store, saved };
  }
  const req = (body: unknown, token?: string) =>
    new Request('https://x/email', { method: 'POST', headers: token ? { Authorization: `Bearer ${token}` } : {}, body: JSON.stringify(body) });

  it('updates: needs her session; her yes is recorded and she joins "Members"', async () => {
    const s = emailStore();
    const list = fakeList();
    expect((await handleEmail(req({ action: 'updates', agree: true }), { store: s.store, list, ai: null })).status).toBe(401);
    const res = await handleEmail(req({ action: 'updates', agree: true }, 'good'), { store: s.store, list, ai: null });
    expect(await res.json()).toEqual({ listed: true });
    expect(s.store.agree).toHaveBeenCalledWith(USER);
    expect(list.subscribe).toHaveBeenCalledWith(EMAIL, 'Ruth');
  });

  it('updates: without her yes nothing goes to MailerLite; an unsubscribed mom is not listed', async () => {
    const s = emailStore();
    const list = fakeList();
    const res = await handleEmail(req({ action: 'updates' }, 'good'), { store: s.store, list, ai: null });
    expect(await res.json()).toEqual({ listed: false });
    expect(list.subscribe).not.toHaveBeenCalled();
    list.subscribe.mockResolvedValueOnce('unsubscribed');
    const r2 = await handleEmail(req({ action: 'updates', agree: true }, 'good'), { store: s.store, list, ai: null });
    expect(await r2.json()).toEqual({ listed: false });
  });

  it('feedback: saved with her choice about being written back to', async () => {
    const s = emailStore();
    const res = await handleEmail(req({ action: 'feedback', token: TOKEN, answer: '  More prayers for teens. ', contactOk: true }), { store: s.store, ai: null, now: () => NOW });
    expect(await res.json()).toEqual({ ok: true, level: 0 });
    expect(s.saved).toEqual([{ id: 'c1', answer: 'More prayers for teens.', contactOk: true }]);
    await handleEmail(req({ action: 'feedback', token: TOKEN, answer: 'Too pricey.' }), { store: s.store, ai: null, now: () => NOW });
    expect(s.saved[1]).toEqual({ id: 'c1', answer: 'Too pricey.', contactOk: false });
  });

  it('feedback: a wrong, missing or old link, and empty or too-long answers, are refused', async () => {
    const s = emailStore();
    const send = (body: object, store = s.store) => handleEmail(req({ action: 'feedback', ...body }), { store, ai: null, now: () => NOW });
    expect((await send({ token: 'c'.repeat(48), answer: 'x' })).status).toBe(404);
    expect((await send({ answer: 'x' })).status).toBe(404);
    expect((await send({ token: TOKEN, answer: 'x' }, emailStore({}, '2026-06-01T00:00:00Z').store)).status).toBe(404);
    expect((await send({ token: TOKEN, answer: '   ' })).status).toBe(400);
    expect((await send({ token: TOKEN, answer: 'x'.repeat(2001) })).status).toBe(400);
    expect(s.saved).toEqual([]);
  });

  it('feedback: gets the safety-only check like all typed text (Level 2 is returned for the support screen)', async () => {
    const s = emailStore();
    const res = await handleEmail(req({ action: 'feedback', token: TOKEN, answer: 'I want to kill myself.' }), { store: s.store, ai: null, now: () => NOW });
    expect(await res.json()).toEqual({ ok: true, level: 2 });
  });
});

describe('Stripe webhook → cancellation email', () => {
  const real = new Stripe('sk_test_dummy');
  const WHSEC = 'whsec_test';
  it('a portal cancel sends her email through the webhook', async () => {
    let saved: SubscriptionRow | null = row();
    const store: BillingStore = {
      userFromToken: async () => null,
      getSubscription: async () => saved,
      saveSubscription: async (r) => {
        saved = { ...(saved as SubscriptionRow), ...r };
      },
      foundingSpotsLeft: async () => 500,
    };
    const stripe = {
      webhooks: real.webhooks,
      subscriptions: {
        retrieve: async () =>
          ({ id: 'sub_1', customer: 'cus_1', status: 'active', cancel_at_period_end: true, cancel_at: null, ended_at: null, metadata: { user_id: USER, plan: 'yearly' }, items: { data: [{ current_period_end: Date.parse(PERIOD_END) / 1000 }] } }) as unknown as Stripe.Subscription,
      },
    } as unknown as Stripe;
    const payload = JSON.stringify({ id: 'evt_1', object: 'event', type: 'customer.subscription.updated', data: { object: { id: 'sub_1' } } });
    const header = real.webhooks.generateTestHeaderString({ payload, secret: WHSEC });
    const m = memoryCancels();
    const sendEmail = vi.fn(async () => {});
    const res = await handleStripeWebhook(new Request('https://x', { method: 'POST', headers: { 'Stripe-Signature': header }, body: payload }), {
      stripe,
      store,
      webhookSecret: WHSEC,
      cancels: { store: m.store, sendEmail, appUrl: APP, now: () => NOW },
    });
    expect(res.status).toBe(200);
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect((sendEmail.mock.calls[0] as unknown as [{ text: string }])[0].text).toContain('until January 4, 2027');
  });
});
