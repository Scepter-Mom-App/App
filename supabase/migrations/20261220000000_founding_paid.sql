-- Founding 500 counts PAID members only (Barbara, 2026-12-09).
-- A trial does not take a spot. A mom who starts a founding trial while spots are open keeps the
-- $29.99 price when she converts, even if the 500 fill during her trial (her Stripe price never
-- changes). Once 500 have paid, checkout stops offering founding to new trials.
-- A spot, once paid, is never reopened (cancelling later does not free it).

alter table public.subscriptions add column paid_at timestamptz;

comment on column public.subscriptions.paid_at is
  'When this membership first became active (paid). Set once by the database, never cleared.';

-- Set the first time the status is 'active' (Stripe: the first payment went through, trial over).
-- Kept forever after, whatever the webhook writes.
create function public.subscriptions_mark_paid()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    new.paid_at := coalesce(old.paid_at, new.paid_at);
  end if;
  if new.paid_at is null and new.status = 'active' then
    new.paid_at := now();
  end if;
  return new;
end;
$$;

create trigger subscriptions_mark_paid
before insert or update on public.subscriptions
for each row execute function public.subscriptions_mark_paid();

-- Rows already paying (Stripe test mode today) count from now.
update public.subscriptions set paid_at = updated_at where paid_at is null and status in ('active', 'past_due');

create or replace function public.founding_spots_left()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select greatest(0, 500 - (
    select count(*)::integer from public.subscriptions s
    where s.plan = 'founding' and s.paid_at is not null
  ))
$$;

create or replace function public.claim_founding_alert()
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  members integer;
  due integer;
  emails text[];
begin
  select count(*)::integer into members from public.subscriptions s
  where s.plan = 'founding' and s.paid_at is not null;

  select t into due from unnest(array[450, 500]) as t
  where members >= t and not exists (select 1 from public.founding_alerts a where a.threshold = t)
  order by t
  limit 1;
  if due is null then return null; end if;

  insert into public.founding_alerts (threshold) values (due) on conflict do nothing;
  if not found then return null; end if; -- another delivery claimed it at the same moment

  select coalesce(array_agg(u.email order by u.email), '{}') into emails
  from public.admins a join auth.users u on u.id = a.user_id
  where u.email is not null;

  return jsonb_build_object('threshold', due, 'members', members, 'emails', to_jsonb(emails));
end;
$$;
