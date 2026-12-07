-- Gentle daily reminders (Barbara, 2026-12-07): two optional reminders, an invitation and never pressure.
--   Morning (default 7:30 AM): today's prayer is ready. Everyone who opts in, while she can receive a prayer.
--   Evening (default 8:30 PM): night prayer is ready. Members and trial (and gift years) only.
-- At most one of each a day, never after 10 PM her time, in her own time zone (daylight saving follows the
-- zone's rules through "at time zone"). Turning a reminder off stops it completely; turning both off on a
-- phone also removes that phone (see src/lib/reminders.ts).

alter table public.profiles alter column reminder_time set default '07:30';
alter table public.profiles
  add column morning_reminder boolean not null default true,
  add column evening_reminder boolean not null default false,
  add column evening_reminder_time time not null default '20:30',
  add constraint reminders_before_ten check (reminder_time < '22:00' and evening_reminder_time < '22:00');
comment on column public.profiles.morning_reminder is 'She wants the morning reminder (on phones where she allowed notifications).';
comment on column public.profiles.evening_reminder is 'She wants the evening reminder (members only).';
grant update (morning_reminder, evening_reminder, evening_reminder_time) on public.profiles to authenticated;

alter table public.push_subscriptions add column last_evening_on date;
grant update (last_evening_on) on public.push_subscriptions to service_role;

-- What is due now. Morning: her morning time has come (up to 3 hours late, never after 10 PM), not yet sent
-- today on this phone, and she can receive a prayer today (so it never leads to a paywall). Evening: the
-- same, for members only. No names: a reminder can show on a locked screen.
drop function public.due_reminders(timestamptz);
create function public.due_reminders(p_now timestamptz default now())
returns table (subscription_id uuid, kind text, endpoint text, p256dh text, auth text, local_date date)
language sql
stable
security definer
set search_path = public
as $$
  with mom as (
    select p.id, p.reminder_time, p.evening_reminder_time, p.morning_reminder, p.evening_reminder,
           (p_now at time zone p.timezone) as local_now,
           public.has_membership(p.id) as member
    from public.profiles p
    where p.onboarded_at is not null
      and (p.morning_reminder or p.evening_reminder)
      and p.timezone in (select name from pg_timezone_names)
  )
  select s.id, 'morning', s.endpoint, s.p256dh, s.auth, m.local_now::date
  from public.push_subscriptions s
  join mom m on m.id = s.user_id
  where m.morning_reminder
    and m.local_now::time >= m.reminder_time
    and m.local_now::time - m.reminder_time < interval '3 hours'
    and m.local_now::time < '22:00'
    and (s.last_sent_on is null or s.last_sent_on < m.local_now::date)
    and (m.member or (select count(*) from public.prayers pr where pr.user_id = m.id) < 3) -- FREE_PRAYERS in plans.ts
  union all
  select s.id, 'evening', s.endpoint, s.p256dh, s.auth, m.local_now::date
  from public.push_subscriptions s
  join mom m on m.id = s.user_id
  where m.evening_reminder
    and m.member
    and m.local_now::time >= m.evening_reminder_time
    and m.local_now::time - m.evening_reminder_time < interval '3 hours'
    and m.local_now::time < '22:00'
    and (s.last_evening_on is null or s.last_evening_on < m.local_now::date);
$$;
revoke all on function public.due_reminders(timestamptz) from public, anon, authenticated;
grant execute on function public.due_reminders(timestamptz) to service_role;

-- "Send me a test reminder" in Settings: her own phones, for the server (which checks her sign-in first).
create function public.reminder_phones(p_user uuid)
returns table (subscription_id uuid, endpoint text, p256dh text, auth text)
language sql
stable
security definer
set search_path = public
as $$
  select s.id, s.endpoint, s.p256dh, s.auth from public.push_subscriptions s where s.user_id = p_user;
$$;
revoke all on function public.reminder_phones(uuid) from public, anon, authenticated;
grant execute on function public.reminder_phones(uuid) to service_role;
