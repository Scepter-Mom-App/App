-- Cancellation flow (Barbara, 2026-12-09).
-- When a member cancels, the Stripe webhook emails her once (when her access ends, how to rejoin, and one optional
-- question, "What could we have done better?") and, only if she gets our marketing emails, moves her to the
-- MailerLite group "Canceled members". When she rejoins, she moves back to "Members".
-- Her answer is anonymous to Barbara unless she ticks "It's okay to write back to me".

-- When she ticked "Send me prayers and updates by email" (app sign-in, unticked by default). Set only by the server
-- (function email), which then adds her to the MailerLite group "Members". Null: she never asked.
alter table public.profiles add column email_updates_at timestamptz;

-- One row per cancellation. Only the server reads or writes it (no policies).
create table public.cancellations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  stripe_subscription_id text not null,
  plan text,
  -- When her membership access ends (or ended).
  access_until timestamptz,
  -- sha256 of the secret in the email's question link (the link works without signing in).
  token_hash text unique,
  created_at timestamptz not null default now(),
  emailed_at timestamptz,
  -- MailerLite: checked (and moved to "Canceled members" if subscribed).
  list_synced_at timestamptz,
  -- She became a member again; then MailerLite moved her back.
  rejoined_at timestamptz,
  rejoin_synced_at timestamptz
);
-- At most one open cancellation per mom, so Stripe sending the same news twice sends one email.
create unique index cancellations_one_open on public.cancellations (user_id) where rejoined_at is null;
create index cancellations_user on public.cancellations (user_id);
alter table public.cancellations enable row level security;
revoke all on public.cancellations from anon, authenticated, service_role;
grant select, insert, update on public.cancellations to service_role;

-- Her answer to "What could we have done better?" One per cancellation (sending again replaces it).
create table public.cancel_feedback (
  cancellation_id uuid primary key references public.cancellations (id) on delete cascade,
  answer text not null check (char_length(btrim(answer)) between 1 and 2000),
  contact_ok boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.cancel_feedback enable row level security;
revoke all on public.cancel_feedback from anon, authenticated, service_role;
grant select, insert, update on public.cancel_feedback to service_role;

-- For the webhook's email: her sign-in email, first name and time zone. Server only.
create function public.cancel_contact(p_user uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('email', u.email, 'first_name', p.first_name, 'timezone', p.timezone)
  from auth.users u left join public.profiles p on p.id = u.id
  where u.id = p_user
$$;
revoke execute on function public.cancel_contact(uuid) from public, anon, authenticated;
grant execute on function public.cancel_contact(uuid) to service_role;

-- Admin page: every answer, newest first. Anonymous (names hidden, no email) unless she ticked
-- "It's okay to write back to me"; then her answer as written and her email.
create function public.admin_cancel_feedback()
returns table (answered_on date, plan text, answer text, email text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
    select f.created_at::date,
           c.plan,
           case when f.contact_ok then f.answer else public.hide_names(f.answer, n.names) end,
           case when f.contact_ok then u.email::text end
    from public.cancel_feedback f
    join public.cancellations c on c.id = f.cancellation_id
    left join auth.users u on u.id = c.user_id
    cross join lateral (
      select coalesce((select array_append(coalesce(pr.children_names, '{}'), pr.first_name)
                       from public.profiles pr where pr.id = c.user_id), '{}') as names
    ) n
    order by f.created_at desc
    limit 500;
end;
$$;
revoke execute on function public.admin_cancel_feedback() from public, anon;
grant execute on function public.admin_cancel_feedback() to authenticated;
