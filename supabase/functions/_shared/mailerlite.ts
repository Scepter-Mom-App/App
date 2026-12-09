/**
 * MailerLite (Barbara's marketing emails), used only from the server. Barbara, 2026-12-09:
 * - "Send me prayers and updates by email" at app sign-in → group "Members".
 * - A member cancels → "Canceled members" (and out of "Members"), ONLY if she gets our marketing emails.
 * - She rejoins → back to "Members", out of "Canceled members", so the win-back emails stop.
 * Never re-add anyone who unsubscribed: every step first looks her up and does nothing unless her status is "active".
 * Groups are found by name and made if missing. Her email is never written to a log.
 */

export const GROUPS = { members: 'Members', canceled: 'Canceled members' } as const;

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

export function mailerLite(apiKey: string, fetchFn: typeof fetch = fetch): MailingList {
  const groupIds = new Map<string, string>();

  async function call(method: string, path: string, label: string, body?: unknown): Promise<any> { // eslint-disable-line @typescript-eslint/no-explicit-any
    const res = await fetchFn(BASE + path, {
      method,
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (res.status === 404) return null;
    // The label never holds her email address.
    if (!res.ok) throw new Error(`MailerLite ${label} failed (${res.status})`);
    if (res.status === 204) return {};
    const text = await res.text();
    return text ? JSON.parse(text) : {};
  }

  async function groupId(name: string): Promise<string> {
    const known = groupIds.get(name);
    if (known) return known;
    const found = await call('GET', `/groups?limit=100&filter%5Bname%5D=${encodeURIComponent(name)}`, 'find group');
    const list = (found?.data ?? []) as { id: string | number; name: string }[];
    let id = list.find((g) => g.name.trim().toLowerCase() === name.toLowerCase())?.id;
    if (id === undefined) {
      const made = await call('POST', '/groups', 'make group', { name });
      id = made?.data?.id;
    }
    if (id === undefined || id === null) throw new Error('MailerLite group missing');
    groupIds.set(name, String(id));
    return String(id);
  }

  async function find(email: string): Promise<Subscriber | null> {
    const r = await call('GET', `/subscribers/${encodeURIComponent(email)}`, 'find subscriber');
    const d = r?.data;
    return d?.id ? { id: String(d.id), status: String(d.status ?? '') } : null;
  }

  const join = async (s: Subscriber, group: string) => call('POST', `/subscribers/${s.id}/groups/${await groupId(group)}`, 'add to group');
  const leave = async (s: Subscriber, group: string) => call('DELETE', `/subscribers/${s.id}/groups/${await groupId(group)}`, 'remove from group');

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
        groups: [await groupId(GROUPS.members)],
        status: 'active',
      });
      return 'added';
    },
    toCanceled: (email) => move(email, GROUPS.canceled, GROUPS.members),
    toMembers: (email) => move(email, GROUPS.members, GROUPS.canceled),
  };
}
