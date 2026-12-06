-- Scepter Milestone 9: morning reminders (Barbara, 2026-12-06).
-- Every morning at her chosen time (profiles.reminder_time, her time zone): "Your prayer for today is ready, [name]."
-- Offered once after her first prayer; turned on per phone; every day; off anytime in Settings.

-- One row per phone she turned reminders on for. Only the push address the browser gave us; nothing else.
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null unique check (endpoint ~ '^https://' and char_length(endpoint) <= 1000),
  p256dh text not null check (char_length(p256dh) between 20 and 200),
  auth text not null check (char_length(auth) between 8 and 100),
  last_sent_on date,
  created_at timestamptz not null default now()
);
comment on table public.push_subscriptions is 'Phones that receive her morning reminder. She adds and removes her own; the server sends and cleans up.';
create index push_subscriptions_user_idx on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;
create policy "Read own reminders" on public.push_subscriptions
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Add own reminders" on public.push_subscriptions
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Remove own reminders" on public.push_subscriptions
  for delete to authenticated using ((select auth.uid()) = user_id);
create policy "Server sends reminders" on public.push_subscriptions
  for all to service_role using (true) with check (true);
revoke all on public.push_subscriptions from anon, authenticated, service_role;
grant select, delete on public.push_subscriptions to authenticated;
grant insert (user_id, endpoint, p256dh, auth) on public.push_subscriptions to authenticated;
-- The server marks what it sent and removes phones that no longer accept reminders.
grant select, delete on public.push_subscriptions to service_role;
grant update (last_sent_on) on public.push_subscriptions to service_role;

-- Scepter's own push identity (VAPID). Made once by the reminders function; the private half never leaves
-- the server: no policies for anyone else, and only service_role may read it.
create table public.push_keys (
  id smallint primary key default 1 check (id = 1),
  public_key text not null,
  private_jwk jsonb not null,
  created_at timestamptz not null default now()
);
comment on table public.push_keys is 'The single VAPID key pair for reminders. Server only.';
alter table public.push_keys enable row level security;
create policy "Server only" on public.push_keys for all to service_role using (true) with check (true);
revoke all on public.push_keys from anon, authenticated, service_role;
grant select, insert on public.push_keys to service_role;

-- Reminders due now: her local time has reached her reminder time (within 3 hours, so a late run still
-- sends but nothing arrives at lunchtime), this phone hasn't had today's yet, and she has finished
-- onboarding. Only moms who can receive a prayer today (member, gift year, or free prayers left), so
-- the reminder never leads to a paywall.
create or replace function public.due_reminders(p_now timestamptz default now())
returns table (subscription_id uuid, endpoint text, p256dh text, auth text, first_name text, local_date date)
language sql
stable
security definer
set search_path = public
as $$
  with mom as (
    select p.id, p.first_name, p.reminder_time, (p_now at time zone p.timezone) as local_now
    from public.profiles p
    where p.onboarded_at is not null
      and p.timezone in (select name from pg_timezone_names)
  )
  select s.id, s.endpoint, s.p256dh, s.auth, m.first_name, m.local_now::date
  from public.push_subscriptions s
  join mom m on m.id = s.user_id
  where m.local_now::time >= m.reminder_time
    and m.local_now::time - m.reminder_time < interval '3 hours'
    and (s.last_sent_on is null or s.last_sent_on < m.local_now::date)
    and (
      public.has_membership(m.id)
      or (select count(*) from public.prayers pr where pr.user_id = m.id) < 3 -- FREE_PRAYERS in plans.ts
    );
$$;
revoke all on function public.due_reminders(timestamptz) from public, anon, authenticated;
grant execute on function public.due_reminders(timestamptz) to service_role;

-- Every 5 minutes, ask the reminders function to send what is due. The function only ever sends what
-- due_reminders() returns, once per phone per day, so the call needs no secret.
-- (Supabase has pg_cron and pg_net; the test database doesn't, so this part is skipped there.)
do $do$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron')
     and exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_cron;
    create extension if not exists pg_net;
    perform cron.schedule(
      'scepter-morning-reminders',
      '*/5 * * * *',
      $cmd$ select net.http_post(
        url := 'https://lbyafoqqfougapkicbpv.supabase.co/functions/v1/reminders',
        body := '{"action":"send"}'::jsonb,
        headers := '{"Content-Type":"application/json"}'::jsonb,
        timeout_milliseconds := 55000
      ) $cmd$
    );
  end if;
end
$do$;
