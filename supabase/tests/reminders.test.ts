// Morning reminders (Milestone 9): encryption, Scepter's push identity, and what gets sent.
import { describe, expect, it, vi } from 'vitest';
import { b64url, encryptPayload, fromB64url, generateVapidKeys, vapidAuthorization, type VapidKeys } from '../functions/_shared/webpush.ts';
import { handleReminders, sendDue, type DueReminder, type RemindersStore } from '../functions/_shared/remindersRequest.ts';
import { EVENING_MESSAGES, MORNING_MESSAGES, pickMessage, reminderPayload } from '../functions/_shared/reminderMessages.ts';

const enc = new TextEncoder();

async function hmac(key: Uint8Array, data: Uint8Array) {
  const k = await crypto.subtle.importKey('raw', key as BufferSource, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, data as BufferSource));
}
async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, n: number) {
  return (await hmac(await hmac(salt, ikm), new Uint8Array([...info, 1]))).slice(0, n);
}

/** What the phone does with the message (RFC 8291), written independently of the sender. */
async function phoneDecrypts(body: Uint8Array, ua: CryptoKeyPair, authSecret: Uint8Array): Promise<string> {
  const salt = body.slice(0, 16);
  const idlen = body[20];
  const asPublic = body.slice(21, 21 + idlen);
  const cipher = body.slice(21 + idlen);
  const uaPublic = new Uint8Array(await crypto.subtle.exportKey('raw', ua.publicKey));
  const asKey = await crypto.subtle.importKey('raw', asPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: asKey }, ua.privateKey, 256));
  const ikm = await hkdf(authSecret, shared, new Uint8Array([...enc.encode('WebPush: info\0'), ...uaPublic, ...asPublic]), 32);
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['decrypt']);
  const plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce }, key, cipher));
  expect(plain.at(-1)).toBe(2); // last record
  return new TextDecoder().decode(plain.slice(0, -1));
}

describe('the message on its way to her phone', () => {
  it('is encrypted so only her phone can read it', async () => {
    const ua = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair;
    const authSecret = crypto.getRandomValues(new Uint8Array(16));
    const p256dh = b64url(new Uint8Array(await crypto.subtle.exportKey('raw', ua.publicKey)));
    const message = reminderPayload('morning', 'phone-1', '2026-12-07', 'https://scepter-mom-app.github.io/App/');
    const body = await encryptPayload(message, { p256dh, auth: b64url(authSecret) });
    expect(new TextDecoder().decode(body)).not.toContain('prayer');
    expect(await phoneDecrypts(body, ua, authSecret)).toBe(message);
  });

  it('carries Scepter’s signed identity for the push service', async () => {
    const keys = await generateVapidKeys();
    const header = await vapidAuthorization('https://web.push.apple.com/QGuQ', keys, 'https://scepter.mom', Date.UTC(2026, 11, 7));
    const m = /^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/.exec(header);
    expect(m).not.toBeNull();
    const [, h, c, sig, k] = m!;
    expect(k).toBe(keys.publicKey);
    const claims = JSON.parse(new TextDecoder().decode(fromB64url(c)));
    expect(claims).toEqual({ aud: 'https://web.push.apple.com', exp: Date.UTC(2026, 11, 7) / 1000 + 12 * 3600, sub: 'https://scepter.mom' });
    const pub = await crypto.subtle.importKey('raw', fromB64url(keys.publicKey) as BufferSource, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    expect(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, fromB64url(sig) as BufferSource, enc.encode(`${h}.${c}`))).toBe(true);
  });

});

describe('the words (Barbara, 2026-12-07): an invitation, never pressure', () => {
  it('seven of each, her own line first, short and calm', () => {
    expect(MORNING_MESSAGES).toHaveLength(7);
    expect(EVENING_MESSAGES).toHaveLength(7);
    expect(MORNING_MESSAGES[0]).toBe('Your prayer for today is ready.');
    expect(EVENING_MESSAGES[0]).toBe('Night prayer is ready when you are.');
    for (const m of [...MORNING_MESSAGES, ...EVENING_MESSAGES]) {
      expect(m.length).toBeLessThanOrEqual(70);
      // No guilt, streaks, counts, missed days, urgency, names or exclamation marks.
      expect(m).not.toMatch(/miss|streak|\d|days? in a row|don’t forget|don't forget|should|must|hurry|again|!|\bonly\b/i);
      expect(m).not.toMatch(/therap|counsel|treatment|diagnos|yahweh/i);
    }
  });

  it('rotates through all seven before repeating, never the same line two days running', () => {
    for (const phone of ['a', 'phone-2', '6f1c']) {
      const week = ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13'].map((d) =>
        pickMessage('evening', phone, d),
      );
      expect(new Set(week).size).toBe(7);
      expect(pickMessage('evening', phone, '2026-12-14')).toBe(week[0]);
    }
  });

  it('the morning one opens today’s prayer; the evening one opens night prayer', () => {
    expect(JSON.parse(reminderPayload('morning', 'a', '2026-12-07', 'https://x/App/'))).toMatchObject({ title: 'Scepter', url: 'https://x/App/', tag: 'scepter-morning' });
    expect(JSON.parse(reminderPayload('evening', 'a', '2026-12-07', 'https://x/App/'))).toMatchObject({ url: 'https://x/App/night', tag: 'scepter-evening' });
  });
});

function store(due: DueReminder[] = []) {
  let keys: VapidKeys | null = null;
  const s: RemindersStore & { sent: [string, string, string][]; removed: string[]; saves: number } = {
    sent: [],
    removed: [],
    saves: 0,
    getKeys: async () => keys,
    saveKeys: async (k) => {
      s.saves++;
      keys = keys ?? k;
      return keys;
    },
    due: async () => due,
    markSent: async (id, kind, d) => void s.sent.push([id, kind, d]),
    remove: async (id) => void s.removed.push(id),
    phones: async (userId) => (userId === 'ruth' ? [phone('p1'), phone('p2')] : []),
    userFromToken: async (t) => (t === 'good-token' ? 'ruth' : null),
  };
  return s;
}
const phone = (id: string, kind: 'morning' | 'evening' = 'morning'): DueReminder => ({ id, endpoint: `https://push.example.com/${id}`, p256dh: 'x', auth: 'y', kind, localDate: '2026-12-07' });
const post = (body: unknown) => new Request('https://x/reminders', { method: 'POST', body: JSON.stringify(body) });

describe('sending', () => {
  it('makes Scepter’s key pair once, and gives the app only the public half', async () => {
    const s = store();
    const deps = { store: s, appUrl: 'https://x/', subject: 'https://scepter.mom' };
    const one = await (await handleReminders(post({ action: 'key' }), deps)).json();
    const two = await (await handleReminders(post({ action: 'key' }), deps)).json();
    expect(one.publicKey).toMatch(/^[A-Za-z0-9_-]{87}$/);
    expect(two).toEqual(one);
    expect(Object.keys(one)).toEqual(['publicKey']);
    expect(s.saves).toBe(1);
  });

  it('delivered → marked for today; phone gone → removed; busy → tried again; refused → not again today', async () => {
    const s = store([phone('ok'), phone('gone'), phone('busy'), phone('refused'), phone('offline')]);
    const statuses: Record<string, number | Error> = { ok: 201, gone: 410, busy: 503, refused: 403, offline: new Error('network') };
    const send = vi.fn(async (t: { endpoint: string }) => {
      const r = statuses[t.endpoint.split('/').pop()!];
      if (r instanceof Error) throw r;
      return r;
    });
    const result = await sendDue({ store: s, appUrl: 'https://x/', subject: 'https://scepter.mom', send });
    expect(result).toEqual({ sent: 1, removed: 1, failed: 3 });
    expect(s.sent).toEqual([
      ['ok', 'morning', '2026-12-07'],
      ['refused', 'morning', '2026-12-07'],
    ]);
    expect(s.removed).toEqual(['gone']);
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ id: 'ok' }), reminderPayload('morning', 'ok', '2026-12-07', 'https://x/'), expect.anything(), 'https://scepter.mom');
  });

  it('an evening reminder is marked as the evening one', async () => {
    const s = store([phone('e1', 'evening')]);
    await sendDue({ store: s, appUrl: 'https://x/', subject: 's', send: async () => 201 });
    expect(s.sent).toEqual([['e1', 'evening', '2026-12-07']]);
  });

  it('a test reminder goes right away to her own phones, only when she is signed in', async () => {
    const s = store();
    const send = vi.fn(async () => 201);
    const deps = { store: s, appUrl: 'https://x/', subject: 's', send };
    const req = (token: string | null, kind: string) =>
      new Request('https://x/reminders', { method: 'POST', headers: token ? { Authorization: `Bearer ${token}` } : {}, body: JSON.stringify({ action: 'test', kind }) });
    expect((await handleReminders(req(null, 'morning'), deps)).status).toBe(401);
    expect((await handleReminders(req('bad', 'morning'), deps)).status).toBe(401);
    expect(await (await handleReminders(req('good-token', 'evening'), deps)).json()).toEqual({ sent: 2 });
    expect(send).toHaveBeenCalledTimes(2);
    expect(JSON.parse((send.mock.calls[0] as unknown[])[1] as string).url).toBe('https://x/night');
    expect(s.sent).toEqual([]); // a test doesn't count as today's reminder
  });

  it('only answers its actions', async () => {
    const deps = { store: store(), appUrl: 'https://x/', subject: 's' };
    expect((await handleReminders(post({ action: 'other' }), deps)).status).toBe(400);
    expect((await handleReminders(new Request('https://x/', { method: 'GET' }), deps)).status).toBe(405);
  });
});
