/**
 * MailerLite (Barbara's marketing emails), used only from the server. Barbara, 2026-12-09:
 * - "Send me prayers and updates by email" at app sign-in → group "Members".
 * - A member cancels → "Canceled members" (and out of "Members"), ONLY if she gets our marketing emails.
 * - She rejoins → back to "Members", out of "Canceled members", so the win-back emails stop.
 * Never re-add anyone who unsubscribed: every step first looks her up and does nothing unless her status is "active".
 * The two groups are fixed by their MailerLite ids (Barbara, 2026-12-11). Her email is never written to a log.
 * A call that fails for a passing reason (no answer, too many requests, a MailerLite server error) is tried again
 * twice, a moment apart; the caller logs a failure that remains and tries again on her next change.
 */

/** Group ids, from MailerLite (Subscribers → Groups). Not secret. */
export const GROUPS = { members: '206410175007950434', canceled: '206410416071377975' } as const;

const TRIES = 3;
const passing = (status: number) => status === 429 || status >= 500;

const BASE = 'https://connect.mailerlite.com/api';

export type Subscriber = { id: string; status: string };

export type MailingList = {
  /** She ticked the box: add her to "Members". 'unsubscribed': she left the list earlier, so nothing was changed. */
  subscribe(email: string, name?: string | null): Promise<'added' | 'updated' | 'unsubscribed'>;
  /** Membership canceled: to "Canceled members". False: not on the list or not subscribed, nothing changed. */
  toCanceled(email: string): Promise<boolean>;
  /** Membership started again: back to "Members". False: not on the list or not subscribed, nothing changed. */
  toMembers(email: string): Promise<boolean>;
};

export function mailerLite(
  apiKey: string,
  fetchFn: typeof fetch = fetch,
  wait: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
): MailingList {
  async function call(method: string, path: string, label: string, body?: unknown): Promise<any> { // eslint-disable-line @typescript-eslint/no-explicit-any
    let res!: Response;
    for (let i = 1; ; i++) {
      try {
        res = await fetchFn(BASE + path, {
          method,
          headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json', Accept: 'application/json' },
          body: body === undefined ? undefined : JSON.stringify(body),
        });
      } catch (e) {
        if (i >= TRIES) throw new Error(`MailerLite ${label} failed (no answer)`, { cause: e });
        await wait(500 * 2 ** (i - 1));
        continue;
      }
      if (!passing(res.status) || i >= TRIES) break;
      await wait(500 * 2 ** (i - 1));
    }
    if (res.status === 404) return null;
    // The label never holds her email address.
    if (!res.ok) throw new Error(`MailerLite ${label} failed (${res.status})`);
    if (res.status === 204) return {};
    const text = await res.text();
    return text ? JSON.parse(text) : {};
  }

  async function find(email: string): Promise<Subscriber | null> {
    const r = await call('GET', `/subscribers/${encodeURIComponent(email)}`, 'find subscriber');
    const d = r?.data;
    return d?.id ? { id: String(d.id), status: String(d.status ?? '') } : null;
  }

  const join = (s: Subscriber, group: string) => call('POST', `/subscribers/${s.id}/groups/${group}`, 'add to group');
  const leave = (s: Subscriber, group: string) => call('DELETE', `/subscribers/${s.id}/groups/${group}`, 'remove from group');

  async function move(email: string, into: string, outOf: string): Promise<boolean> {
    const s = await find(email);
    if (!s || s.status !== 'active') return false;
    await join(s, into);
    await leave(s, outOf);
    return true;
  }

  return {
    async subscribe(email, name) {
      const s = await find(email);
      const fields = name?.trim() ? { name: name.trim() } : undefined;
      if (s) {
        if (s.status !== 'active') return 'unsubscribed';
        await join(s, GROUPS.members);
        if (fields) await call('PUT', `/subscribers/${s.id}`, 'update name', { fields });
        return 'updated';
      }
      await call('POST', '/subscribers', 'add subscriber', {
        email,
        ...(fields ? { fields } : {}),
        groups: [GROUPS.members],
        status: 'active',
      });
      return 'added';
    },
    toCanceled: (email) => move(email, GROUPS.canceled, GROUPS.members),
    toMembers: (email) => move(email, GROUPS.members, GROUPS.canceled),
  };
}
