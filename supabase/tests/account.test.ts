// Milestone 10: delete my account. Stripe first (membership ends now, no refund), then everything else.
import { describe, expect, it, vi } from 'vitest';
import { handleAccount, type AccountStore } from '../functions/_shared/accountRequest.ts';

function setup(customer: string | null = 'cus_1') {
  const order: string[] = [];
  const store: AccountStore = {
    userFromToken: async (t) => (t === 'good' ? { id: 'u1' } : null),
    stripeCustomer: async () => customer,
    deleteUser: vi.fn(async (id: string) => void order.push(`delete ${id}`)),
  };
  const stripe = { customers: { del: vi.fn(async (id: string) => void order.push(`stripe ${id}`)) } };
  return { store, stripe, order };
}
const post = (body: unknown, token = 'good') =>
  new Request('https://x/account', { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify(body) });

describe('delete my account', () => {
  it('ends her membership in Stripe first, then deletes her account', async () => {
    const { store, stripe, order } = setup();
    const res = await handleAccount(post({ action: 'delete' }), { store, stripe });
    expect(res.status).toBe(200);
    expect(order).toEqual(['stripe cus_1', 'delete u1']);
  });

  it('without a membership, just deletes her account', async () => {
    const { store, stripe, order } = setup(null);
    await handleAccount(post({ action: 'delete' }), { store, stripe });
    expect(order).toEqual(['delete u1']);
  });

  it('if Stripe fails, nothing is deleted (she is never charged for an account that is gone)', async () => {
    const { store, stripe } = setup();
    stripe.customers.del.mockRejectedValueOnce(Object.assign(new Error('down'), { code: 'api_error' }));
    await expect(handleAccount(post({ action: 'delete' }), { store, stripe })).rejects.toThrow('down');
    expect(store.deleteUser).not.toHaveBeenCalled();
    expect((await handleAccount(post({ action: 'delete' }), { store, stripe: null })).status).toBe(503);
    expect(store.deleteUser).not.toHaveBeenCalled();
  });

  it('a customer already gone in Stripe is fine', async () => {
    const { store, stripe, order } = setup();
    stripe.customers.del.mockRejectedValueOnce(Object.assign(new Error('No such customer'), { code: 'resource_missing' }));
    expect((await handleAccount(post({ action: 'delete' }), { store, stripe })).status).toBe(200);
    expect(order).toEqual(['delete u1']);
  });

  it('only her own account, only when signed in, only the delete action', async () => {
    const { store, stripe } = setup();
    expect((await handleAccount(post({ action: 'delete' }, 'bad'), { store, stripe })).status).toBe(401);
    expect((await handleAccount(post({ action: 'other' }), { store, stripe })).status).toBe(400);
    expect((await handleAccount(new Request('https://x/', { method: 'GET' }), { store, stripe })).status).toBe(405);
    expect(store.deleteUser).not.toHaveBeenCalled();
  });
});
