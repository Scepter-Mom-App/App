-- Paywall counts (Barbara, 2026-12-08): how many open the membership screen, how many open checkout, and how
-- many pay, split by plan, so she can see if anyone stops at the price.
-- Anonymous like support_screen_counts: one number per month, event and plan. No user id, no device, no time.
--   view     = the membership screen shown to a mom who isn't a member (plan 'none'; from the app)
--   checkout = Stripe Checkout opened for a plan (from the billing function)
--   paid     = a new membership started from checkout (from the Stripe webhook, once per subscription)

create table public.paywall_counts (
  month date not null,
  event text not null check (event in ('view', 'checkout', 'paid')),
  plan text not null check (plan in ('none', 'founding', 'yearly', 'monthly')),
  count integer not null default 0,
  primary key (month, event, plan)
);

alter table public.paywall_counts enable row level security;
-- No policies: nobody reads or writes it directly, only through the functions below.
revoke all on public.paywall_counts from anon, authenticated, service_role;

create function public.add_paywall_count(p_event text, p_plan text)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  insert into public.paywall_counts as c (month, event, plan, count)
  values (date_trunc('month', now())::date, p_event, p_plan, 1)
  on conflict (month, event, plan) do update set count = c.count + 1
$$;
revoke execute on function public.add_paywall_count(text, text) from public, anon, authenticated, service_role;

-- The app: "she saw the membership screen". Only 'view' can be counted from a phone.
create function public.count_paywall_view()
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  select public.add_paywall_count('view', 'none')
$$;
revoke execute on function public.count_paywall_view() from public, anon;
grant execute on function public.count_paywall_view() to authenticated;

-- The server (billing function and webhook): checkout opened / membership paid, by plan.
create function public.count_paywall_server(p_event text, p_plan text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if p_event not in ('checkout', 'paid') or p_plan not in ('founding', 'yearly', 'monthly') then
    raise exception 'bad count' using errcode = '22023';
  end if;
  perform public.add_paywall_count(p_event, p_plan);
end;
$$;
revoke execute on function public.count_paywall_server(text, text) from public, anon, authenticated;
grant execute on function public.count_paywall_server(text, text) to service_role;

-- Admin: the last 6 months of counts.
create function public.admin_paywall()
returns table (month date, event text, plan text, count integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
    select c.month, c.event, c.plan, c.count from public.paywall_counts c
    where c.month >= (date_trunc('month', now()) - interval '5 months')::date
    order by c.month desc, c.event, c.plan;
end;
$$;
revoke execute on function public.admin_paywall() from public, anon;
grant execute on function public.admin_paywall() to authenticated;
