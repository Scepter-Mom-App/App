-- Church sponsorship checkout and "sponsor a mom" (Barbara, 2026-12-13).
--
-- A church buys 5–200 memberships on scepter.mom/churches (Stripe Checkout, one payment). The webhook makes one
-- church code per membership, grouped as a batch under the church's name: the same code_batches and
-- membership_codes Barbara's hand-made church codes use, redeemed on the same /redeem screen. Codes can be used for
-- 12 months from the purchase; each gives one free year, no card.
--
-- The church's contact gets two private links (no sign-in), each a long random token stored here only as a hash:
--   cards  → the printable gift cards (the unused codes)
--   report → how many codes are used and how many remain. Never who used them.
--
-- "Sponsor a mom": Barbara marks a batch she makes by hand as sponsored; /admin/codes counts paid memberships,
-- sponsored memberships earned (one per 10 paid) and given.
--
-- 14 days before a church-sponsored year ends, the mom gets one email inviting her to continue at the regular price
-- (only if she said yes to email updates). Church years never count toward the founding 500 (that counts
-- subscriptions.paid_at) and never get founding pricing (checked in billing.ts and on /membership).

alter table public.code_batches
  add column stripe_session_id text unique,
  add column contact_name text check (contact_name is null or char_length(contact_name) between 1 and 80),
  add column contact_email text check (contact_email is null or char_length(contact_email) between 3 and 254),
  add column paid_cents int check (paid_cents is null or paid_cents >= 0),
  add column cards_token_hash text unique,
  add column report_token_hash text unique,
  add column emailed_at timestamptz,
  add column sponsored boolean not null default false;

comment on column public.code_batches.stripe_session_id is 'Set for a batch a church bought on /churches; null for codes Barbara made by hand.';
comment on column public.code_batches.sponsored is 'Barbara made these codes for moms who asked for a sponsored membership.';

-- The "your year ends in 14 days" email, once per code year.
alter table public.code_memberships add column ending_emailed_at timestamptz;

-- sha256 of a private link's token, as hex.
create function public.token_hash(p_token text)
returns text
language sql
immutable
set search_path = ''
as $$
  select encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex')
$$;
revoke execute on function public.token_hash(text) from public, anon, authenticated;

-- 64 random hex characters (two random UUIDs).
create function public.new_link_token()
returns text
language sql
volatile
set search_path = ''
as $$
  select replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')
$$;
revoke execute on function public.new_link_token() from public, anon, authenticated;

-- The webhook, after a church's payment. The same payment always gives the same batch and codes.
-- Until the email has been sent, every call makes fresh link tokens (only their hashes are kept) and returns them,
-- so a retried email always carries links that work. After that, no tokens are returned.
create function public.church_batch_for_session(
  p_session text, p_church text, p_contact_name text, p_contact_email text, p_quantity int, p_paid_cents int
)
returns table (batch_id uuid, church_name text, expires_on date, codes text[], cards_token text, report_token text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  b public.code_batches;
  made int := 0;
  ct text;
  rt text;
begin
  if p_quantity < 1 or p_quantity > 200 then raise exception 'between 1 and 200 memberships' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtext('church:' || p_session));
  select * into b from public.code_batches where stripe_session_id = p_session;
  if b.id is null then
    insert into public.code_batches (church_name, expires_on, stripe_session_id, contact_name, contact_email, paid_cents)
    values (left(trim(p_church), 120), (now() + interval '1 year')::date, p_session,
            nullif(left(trim(p_contact_name), 80), ''), nullif(left(trim(p_contact_email), 254), ''), p_paid_cents)
    returning * into b;
    while made < p_quantity loop
      begin
        insert into public.membership_codes (code, kind, batch_id) values (public.new_membership_code(), 'church', b.id);
        made := made + 1;
      exception when unique_violation then
        -- the same random code twice: try another
      end;
    end loop;
  end if;
  if b.emailed_at is null then
    ct := public.new_link_token();
    rt := public.new_link_token();
    update public.code_batches set cards_token_hash = public.token_hash(ct), report_token_hash = public.token_hash(rt) where id = b.id;
  end if;
  return query
    select b.id, b.church_name, b.expires_on,
           array(select c.code from public.membership_codes c where c.batch_id = b.id order by c.created_at, c.code),
           ct, rt;
end $$;
revoke execute on function public.church_batch_for_session(text, text, text, text, int, int) from public, anon, authenticated;
grant execute on function public.church_batch_for_session(text, text, text, text, int, int) to service_role;

create function public.mark_church_emailed(p_session text)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.code_batches set emailed_at = now() where stripe_session_id = p_session and emailed_at is null;
$$;
revoke execute on function public.mark_church_emailed(text) from public, anon, authenticated;
grant execute on function public.mark_church_emailed(text) to service_role;

-- The printable cards (private link, no sign-in): the church's name and its codes not yet used.
create function public.church_cards(p_token text)
returns table (church_name text, expires_on date, codes text[])
language sql
stable
security definer
set search_path = ''
as $$
  select b.church_name, b.expires_on,
         array(select c.code from public.membership_codes c where c.batch_id = b.id and c.redeemed_by is null order by c.created_at, c.code)
  from public.code_batches b
  where char_length(coalesce(p_token, '')) = 64 and b.cards_token_hash = public.token_hash(p_token)
$$;
revoke execute on function public.church_cards(text) from public;
grant execute on function public.church_cards(text) to anon, authenticated;

-- The church's report (private link, no sign-in): counts only. Never which moms, never any details.
create function public.church_report(p_token text)
returns table (church_name text, expires_on date, total int, redeemed int)
language sql
stable
security definer
set search_path = ''
as $$
  select b.church_name, b.expires_on,
         (select count(*)::int from public.membership_codes c where c.batch_id = b.id),
         (select count(c.redeemed_at)::int from public.membership_codes c where c.batch_id = b.id)
  from public.code_batches b
  where char_length(coalesce(p_token, '')) = 64 and b.report_token_hash = public.token_hash(p_token)
$$;
revoke execute on function public.church_report(text) from public;
grant execute on function public.church_report(text) to anon, authenticated;

-- Barbara's hand-made codes, now with "sponsored".
drop function public.create_church_codes(text, int, date);
create function public.create_church_codes(p_church text, p_count int, p_expires date, p_sponsored boolean default false)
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
  insert into public.code_batches (church_name, expires_on, created_by, sponsored)
  values (trim(p_church), p_expires, (select auth.uid()), coalesce(p_sponsored, false)) returning id into bid;
  while made < p_count loop
    begin
      insert into public.membership_codes (code, kind, batch_id) values (public.new_membership_code(), 'church', bid);
      made := made + 1;
    exception when unique_violation then
      -- try another
    end;
  end loop;
  return bid;
end $$;
revoke execute on function public.create_church_codes(text, int, date, boolean) from public, anon;
grant execute on function public.create_church_codes(text, int, date, boolean) to authenticated;

-- Admin list: every batch with its date, number of codes, amount paid (bought on /churches) and codes used.
drop function public.church_batches();
create function public.church_batches()
returns table (
  id uuid, church_name text, expires_on date, created_at timestamptz, total int, used int,
  paid_cents int, contact_name text, contact_email text, sponsored boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
    select b.id, b.church_name, b.expires_on, b.created_at, count(c.code)::int, count(c.redeemed_by)::int,
           b.paid_cents, b.contact_name, b.contact_email, b.sponsored
    from public.code_batches b left join public.membership_codes c on c.batch_id = b.id
    group by b.id order by b.created_at desc;
end $$;
revoke execute on function public.church_batches() from public, anon;
grant execute on function public.church_batches() to authenticated;

-- "For every 10 memberships, we sponsor one." Paid = members who have paid (subscriptions.paid_at), gifts bought,
-- and memberships churches bought. Earned = paid / 10, rounded down. Given = codes in batches marked sponsored.
create function public.admin_sponsorship()
returns table (paid int, earned int, given int)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  n int;
begin
  if not public.is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  n := (select count(*) from public.subscriptions where paid_at is not null)
     + (select count(*) from public.membership_codes where kind = 'gift')
     + (select count(*) from public.membership_codes c join public.code_batches b on b.id = c.batch_id where b.stripe_session_id is not null);
  return query select n, n / 10,
    (select count(*)::int from public.membership_codes c join public.code_batches b on b.id = c.batch_id where b.sponsored);
end $$;
revoke execute on function public.admin_sponsorship() from public, anon;
grant execute on function public.admin_sponsorship() to authenticated;

-- Did she ever have a church-sponsored year? (No founding price for her; Barbara, 2026-12-13.)
create function public.had_church_year(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.code_memberships m where m.user_id = p_user and m.kind = 'church')
$$;
revoke execute on function public.had_church_year(uuid) from public, anon, authenticated;
grant execute on function public.had_church_year(uuid) to service_role;

-- Moms whose church-sponsored year ends within 14 days, who said yes to email updates, who have not become paying
-- members, and who have not had this email yet. For the reminders job (server only).
create function public.church_years_ending(p_now timestamptz default now())
returns table (user_id uuid, email text, first_name text, timezone text, church_name text, ends_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select m.user_id, u.email, p.first_name, p.timezone, m.church_name, m.ends_at
  from public.code_memberships m
  join public.profiles p on p.id = m.user_id
  join auth.users u on u.id = m.user_id
  where m.kind = 'church'
    and m.ending_emailed_at is null
    and m.ends_at > p_now
    and m.ends_at <= p_now + interval '14 days'
    and p.email_updates_at is not null
    and u.email is not null
    and not exists (
      select 1 from public.subscriptions s where s.user_id = m.user_id and s.status in ('trialing', 'active', 'past_due')
    )
$$;
revoke execute on function public.church_years_ending(timestamptz) from public, anon, authenticated;
grant execute on function public.church_years_ending(timestamptz) to service_role;

create function public.mark_church_year_emailed(p_user uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.code_memberships set ending_emailed_at = now() where user_id = p_user and kind = 'church';
$$;
revoke execute on function public.mark_church_year_emailed(uuid) from public, anon, authenticated;
grant execute on function public.mark_church_year_emailed(uuid) to service_role;

-- A new code year starts fresh (redeem_code's upsert replaces the row, but keep the email flag honest).
create function public.reset_ending_email()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.code is distinct from old.code then new.ending_emailed_at := null; end if;
  return new;
end $$;
create trigger code_memberships_reset_ending before update on public.code_memberships
  for each row execute function public.reset_ending_email();
