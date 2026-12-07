/**
 * Delete my account (Milestone 10, Barbara 2026-12-07: "cancel now, no refund").
 * 1. Her Stripe customer is deleted, which ends any membership at once (no refund) and removes her saved card.
 * 2. Her sign-in is deleted; every table that holds her data goes with it ("on delete cascade", tested).
 * If step 1 fails, nothing is deleted, so she is never charged for an account that no longer exists.
 */
export type AccountStore = {
  userFromToken(token: string): Promise<{ id: string } | null>;
  stripeCustomer(userId: string): Promise<string | null>;
  deleteUser(userId: string): Promise<void>;
};
export type StripeCustomers = { customers: { del(id: string): Promise<unknown> } };

const json = (status: number, body: unknown, cors: Record<string, string>) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

export async function handleAccount(
  req: Request,
  deps: { store: AccountStore; stripe: StripeCustomers | null },
  cors: Record<string, string> = {},
): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (req.method !== 'POST') return json(405, { error: 'method' }, cors);
  const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  const user = token ? await deps.store.userFromToken(token) : null;
  if (!user) return json(401, { error: 'signed out' }, cors);
  let body: { action?: unknown };
  try {
    body = await req.json();
  } catch {
    return json(400, { error: 'body' }, cors);
  }
  if (body.action !== 'delete') return json(400, { error: 'action' }, cors);

  const customer = await deps.store.stripeCustomer(user.id);
  if (customer) {
    if (!deps.stripe) return json(503, { error: 'payments not set up' }, cors);
    try {
      await deps.stripe.customers.del(customer);
    } catch (e) {
      // Already gone in Stripe: nothing left to cancel.
      if ((e as { code?: string })?.code !== 'resource_missing') throw e;
    }
  }
  await deps.store.deleteUser(user.id);
  return json(200, { deleted: true }, cors);
}

/** The real store, using a Supabase client with the service role (server only). */
export function supabaseAccountStore(admin: {
  auth: {
    getUser(token: string): Promise<{ data: { user: { id: string } | null }; error: unknown }>;
    admin: { deleteUser(id: string): Promise<{ error: unknown }> };
  };
  from(table: string): any; // eslint-disable-line @typescript-eslint/no-explicit-any
}): AccountStore {
  return {
    async userFromToken(token) {
      const { data, error } = await admin.auth.getUser(token);
      return error || !data.user ? null : { id: data.user.id };
    },
    async stripeCustomer(userId) {
      const { data, error } = await admin.from('subscriptions').select('stripe_customer_id').eq('user_id', userId).maybeSingle();
      if (error) throw error;
      return (data?.stripe_customer_id as string | null) ?? null;
    },
    async deleteUser(userId) {
      const { error } = await admin.auth.admin.deleteUser(userId);
      if (error) throw error;
    },
  };
}
