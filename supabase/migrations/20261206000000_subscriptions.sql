-- Scepter: memberships (Milestone 5)
--
-- One row per user who has ever started checkout. Written ONLY by the server (Stripe webhook and
-- billing function, as service_role). She can read her own row; nobody else can.

create table public.subscriptions (
  user_id uuid primary key references auth.users (id) on delete cascade,
  stripe_customer_id text unique,
  stripe_subscription_id text unique,
  plan text check (plan is null or plan in ('monthly', 'yearly', 'founding')),
  status text not null default 'none' check (
    status in ('none', 'incomplete', 'incomplete_expired', 'trialing', 'active', 'past_due', 'canceled', 'unpaid', 'paused')
  ),
  trial_end timestamptz,
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  -- A free trial is offered once per person.
  had_trial boolean not null default false,
  updated_at timestamptz not null default now()
);

comment on table public.subscriptions is 'Membership state mirrored from Stripe. Server-written only.';

create trigger subscriptions_touch_updated_at
before update on public.subscriptions
for each row execute function public.touch_updated_at();

alter table public.subscriptions enable row level security;

create policy "Read own membership" on public.subscriptions
  for select to authenticated using ((select auth.uid()) = user_id);

revoke all on public.subscriptions from anon, authenticated;
grant select on public.subscriptions to authenticated;
grant select, insert, update on public.subscriptions to service_role;
