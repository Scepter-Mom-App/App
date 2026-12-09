-- Founding alerts (Barbara, 2026-12-09): email her when founding members reach 450, and again at 500, so she knows
-- when to update the Day 7 email. Each alert is sent once. The addresses are the admins' sign-in emails, read here
-- so no address is ever written in the code (the repository is public).

create table public.founding_alerts (
  threshold integer primary key check (threshold in (450, 500)),
  sent_at timestamptz not null default now()
);
alter table public.founding_alerts enable row level security;
-- No policies: only the functions below touch it.
revoke all on public.founding_alerts from anon, authenticated, service_role;

-- The webhook asks after each membership change: is an alert due? If so it is claimed (so it is sent once) and the
-- answer says which, the founding count and whom to email. Nothing due: null.
create function public.claim_founding_alert()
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
  where s.plan = 'founding' and s.status not in ('none', 'incomplete', 'incomplete_expired');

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

-- The email couldn't be sent: free the alert so the next membership change tries again.
create function public.release_founding_alert(p_threshold integer)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  delete from public.founding_alerts where threshold = p_threshold
$$;

revoke execute on function public.claim_founding_alert(), public.release_founding_alert(integer) from public, anon, authenticated;
grant execute on function public.claim_founding_alert(), public.release_founding_alert(integer) to service_role;
