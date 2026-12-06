-- Scepter Milestone 6: gift a membership and church codes (Barbara, 2026-12-06).
--
-- * A gift ($39, one-time) is bought without an account. Stripe confirms payment, then the server creates
--   one code (create_gift_code) and emails it to the buyer.
-- * Barbara creates batches of church codes from her admin page (create_church_codes).
-- * A mom redeems a code (redeem_code) for one free year, no card. If she already has a membership, the
--   code is kept unused so she can pass it on or use it later.
-- * Membership = an active Stripe subscription OR an active code year (has_membership, membership_status).
-- Nobody can read codes directly: only Barbara through admin functions, and the server.

-- ---------- Admins ----------
create table public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
comment on table public.admins is 'Who may open the admin page. Added by hand in the Supabase dashboard.';
alter table public.admins enable row level security;
create policy "See own admin row" on public.admins for select to authenticated using ((select auth.uid()) = user_id);
revoke all on public.admins from anon, authenticated, service_role;
grant select on public.admins to authenticated;

create function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.admins a where a.user_id = (select auth.uid()))
$$;
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- ---------- Codes ----------
create table public.code_batches (
  id uuid primary key default gen_random_uuid(),
  church_name text not null check (char_length(church_name) between 2 and 120),
  expires_on date not null,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.membership_codes (
  code text primary key check (code ~ '^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{5}-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{5}$'),
  kind text not null check (kind in ('gift', 'church')),
  batch_id uuid references public.code_batches (id) on delete cascade,
  -- Gifts: the Stripe Checkout session that paid for it, and what the buyer wrote.
  stripe_session_id text unique,
  recipient_name text check (recipient_name is null or char_length(recipient_name) <= 60),
  message text check (message is null or char_length(message) <= 300),
  emailed_at timestamptz,
  redeemed_by uuid references auth.users (id) on delete set null,
  redeemed_at timestamptz,
  created_at timestamptz not null default now(),
  check ((kind = 'church') = (batch_id is not null)),
  check ((kind = 'gift') = (stripe_session_id is not null))
);
create index membership_codes_batch_idx on public.membership_codes (batch_id);

-- Her free year from a code.
create table public.code_memberships (
  user_id uuid primary key references auth.users (id) on delete cascade,
  code text not null references public.membership_codes (code),
  kind text not null check (kind in ('gift', 'church')),
  church_name text,
  starts_at timestamptz not null default now(),
  ends_at timestamptz not null
);

-- Wrong-code attempts per day (stops guessing).
create table public.code_attempts (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null default current_date,
  attempts int not null default 0,
  primary key (user_id, day)
);

alter table public.code_batches enable row level security;
alter table public.membership_codes enable row level security;
alter table public.code_memberships enable row level security;
alter table public.code_attempts enable row level security;

create policy "Read own code year" on public.code_memberships for select to authenticated using ((select auth.uid()) = user_id);

revoke all on public.code_batches, public.membership_codes, public.code_memberships, public.code_attempts from anon, authenticated, service_role;
grant select on public.code_memberships to authenticated;
-- The gift function reads a paid gift's code to show the gift card and marks it emailed.
grant select, update (emailed_at) on public.membership_codes to service_role;
grant select on public.code_memberships to service_role;

-- A new random code like "K7QX2-MP4RW" (32 easy-to-read characters, no 0/O, 1/I).
create function public.new_membership_code()
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  alphabet constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  b bytea := uuid_send(gen_random_uuid()) || uuid_send(gen_random_uuid());
  out text := '';
begin
  for i in 0..9 loop
    out := out || substr(alphabet, (get_byte(b, i) % 32) + 1, 1);
    if i = 4 then out := out || '-'; end if;
  end loop;
  return out;
end $$;
revoke execute on function public.new_membership_code() from public, anon, authenticated;

-- The server, after Stripe confirms a gift was paid. Same session, same code (safe to call twice).
create function public.create_gift_code(p_session text, p_recipient text, p_message text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  c text;
begin
  select code into c from public.membership_codes where stripe_session_id = p_session;
  if c is not null then return c; end if;
  loop
    c := public.new_membership_code();
    begin
      insert into public.membership_codes (code, kind, stripe_session_id, recipient_name, message)
      values (c, 'gift', p_session, nullif(left(trim(p_recipient), 60), ''), nullif(left(trim(p_message), 300), ''));
      return c;
    exception when unique_violation then
      select code into c from public.membership_codes where stripe_session_id = p_session;
      if c is not null then return c; end if;
    end;
  end loop;
end $$;
revoke execute on function public.create_gift_code(text, text, text) from public, anon, authenticated;
grant execute on function public.create_gift_code(text, text, text) to service_role;

-- ---------- Membership ----------
create or replace function public.has_membership(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.subscriptions s
    where s.user_id = p_user and s.status in ('trialing', 'active', 'past_due')
  ) or exists (
    select 1 from public.code_memberships m where m.user_id = p_user and m.ends_at > now()
  )
$$;

-- Her membership for the server: the Stripe status if it gives access, else 'gift' during a code year,
-- else the Stripe status (or null).
create function public.membership_status(p_user uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when s.status in ('trialing', 'active', 'past_due') then s.status
    when exists (select 1 from public.code_memberships m where m.user_id = p_user and m.ends_at > now()) then 'gift'
    else s.status
  end
  from (select (select status from public.subscriptions where user_id = p_user) as status) s
$$;
revoke execute on function public.membership_status(uuid) from public, anon, authenticated;
grant execute on function public.membership_status(uuid) to service_role;

-- ---------- Redeeming ----------
-- Returns: 'ok' | 'invalid' | 'used' | 'expired' | 'member' | 'too_many' | 'signed_out'.
create function public.redeem_code(p_code text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  c public.membership_codes;
  b public.code_batches;
  tries int;
  clean text := upper(regexp_replace(coalesce(p_code, ''), '[^0-9A-Za-z]', '', 'g'));
begin
  if uid is null then return 'signed_out'; end if;
  select attempts into tries from public.code_attempts where user_id = uid and day = current_date;
  if coalesce(tries, 0) >= 10 then return 'too_many'; end if;

  if char_length(clean) = 10 then
    select * into c from public.membership_codes where code = left(clean, 5) || '-' || right(clean, 5) for update;
  end if;
  if c.code is null then
    insert into public.code_attempts (user_id, day, attempts) values (uid, current_date, 1)
      on conflict (user_id, day) do update set attempts = public.code_attempts.attempts + 1;
    return 'invalid';
  end if;
  if c.redeemed_by is not null then return case when c.redeemed_by = uid then 'ok' else 'used' end; end if;
  if c.kind = 'church' then
    select * into b from public.code_batches where id = c.batch_id;
    if b.expires_on < current_date then return 'expired'; end if;
  end if;
  -- Already a member (paid, trial or a code year): keep the code for another mom or for later.
  if public.has_membership(uid) then return 'member'; end if;

  update public.membership_codes set redeemed_by = uid, redeemed_at = now() where code = c.code;
  insert into public.code_memberships (user_id, code, kind, church_name, starts_at, ends_at)
  values (uid, c.code, c.kind, b.church_name, now(), now() + interval '1 year')
  on conflict (user_id) do update
    set code = excluded.code, kind = excluded.kind, church_name = excluded.church_name,
        starts_at = excluded.starts_at, ends_at = excluded.ends_at;
  return 'ok';
end $$;
revoke execute on function public.redeem_code(text) from public, anon;
grant execute on function public.redeem_code(text) to authenticated;

-- ---------- Barbara's admin page ----------
create function public.create_church_codes(p_church text, p_count int, p_expires date)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  bid uuid;
  made int := 0;
begin
  if not public.is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_count < 1 or p_count > 500 then raise exception 'between 1 and 500 codes' using errcode = '22023'; end if;
  if p_expires <= current_date then raise exception 'the end date must be in the future' using errcode = '22023'; end if;
  insert into public.code_batches (church_name, expires_on, created_by)
  values (trim(p_church), p_expires, (select auth.uid())) returning id into bid;
  while made < p_count loop
    begin
      insert into public.membership_codes (code, kind, batch_id) values (public.new_membership_code(), 'church', bid);
      made := made + 1;
    exception when unique_violation then
      -- try another code
    end;
  end loop;
  return bid;
end $$;

create function public.church_batches()
returns table (id uuid, church_name text, expires_on date, created_at timestamptz, total int, used int)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
    select b.id, b.church_name, b.expires_on, b.created_at, count(c.code)::int, count(c.redeemed_by)::int
    from public.code_batches b left join public.membership_codes c on c.batch_id = b.id
    group by b.id order by b.created_at desc;
end $$;

create function public.batch_codes(p_batch uuid)
returns table (code text, redeemed boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  return query select c.code, c.redeemed_at is not null from public.membership_codes c where c.batch_id = p_batch order by c.created_at, c.code;
end $$;

-- Gifts sold and used (counts only; never who bought or received them).
create function public.gift_counts()
returns table (sold int, redeemed int)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  return query select count(*)::int, count(redeemed_by)::int from public.membership_codes where kind = 'gift';
end $$;

revoke execute on function public.create_church_codes(text, int, date), public.church_batches(), public.batch_codes(uuid), public.gift_counts() from public, anon;
grant execute on function public.create_church_codes(text, int, date), public.church_batches(), public.batch_codes(uuid), public.gift_counts() to authenticated;
