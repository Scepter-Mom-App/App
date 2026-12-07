-- Scepter Milestone 10: Barbara's admin area and verse review (Barbara, 2026-12-07).
--
-- * Verse review: Barbara removes a library verse or approves a category from /admin. Removed verses are
--   skipped everywhere at once (daily prayer, journal, night prayer, recap, wisdom). Not personal data, so
--   every signed-in mom and the server may read the list; only admin functions write it.
-- * AI quality: a sample of AI prayers and the "Not quite" feed, with her first name and her children's
--   names replaced by [name] and no account shown. Journal text is never read here. Saved wisdom answers are
--   not included (they hold her question and the promise is that nobody reads them).
-- * Metrics: counts only.
-- * Account deletion is done by the `account` function (Stripe first, then the auth user; every table that
--   holds her data is removed with her account by "on delete cascade").

-- ---------- Verse review ----------
create table public.verse_removals (
  category text not null check (char_length(category) between 1 and 60),
  ref text not null check (char_length(ref) between 3 and 40),
  removed_at timestamptz not null default now(),
  primary key (category, ref)
);
comment on table public.verse_removals is 'Library verses Barbara removed. Skipped everywhere.';

create table public.verse_category_approvals (
  category text primary key check (char_length(category) between 1 and 60),
  approved_at timestamptz not null default now()
);
comment on table public.verse_category_approvals is 'Categories Barbara has approved after review.';

alter table public.verse_removals enable row level security;
alter table public.verse_category_approvals enable row level security;
create policy "Anyone signed in reads removals" on public.verse_removals for select to authenticated using (true);
create policy "Server reads removals" on public.verse_removals for select to service_role using (true);
create policy "Anyone signed in reads approvals" on public.verse_category_approvals for select to authenticated using (true);
revoke all on public.verse_removals, public.verse_category_approvals from anon, authenticated, service_role;
grant select on public.verse_removals, public.verse_category_approvals to authenticated;
grant select on public.verse_removals to service_role;

create function public.admin_set_verse(p_category text, p_ref text, p_removed boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_removed then
    insert into public.verse_removals (category, ref) values (p_category, p_ref) on conflict do nothing;
  else
    delete from public.verse_removals where category = p_category and ref = p_ref;
  end if;
end;
$$;

create function public.admin_approve_category(p_category text, p_approved boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_approved then
    insert into public.verse_category_approvals (category) values (p_category)
      on conflict (category) do update set approved_at = now();
  else
    delete from public.verse_category_approvals where category = p_category;
  end if;
end;
$$;

-- ---------- Names hidden ----------
-- Whole words only, any letter case: "Ruth" → "[name]", but "truth" stays.
create function public.hide_names(p_text text, p_names text[])
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  n text;
  t text := p_text;
begin
  if t is null then return null; end if;
  foreach n in array coalesce(p_names, '{}') loop
    n := btrim(n);
    if char_length(n) >= 2 then
      t := regexp_replace(t, '\m' || regexp_replace(n, '([.*+?^${}()|\[\]\\])', '\\\1', 'g') || '\M', '[name]', 'gi');
    end if;
  end loop;
  return t;
end;
$$;
revoke execute on function public.hide_names(text, text[]) from public, anon, authenticated;

-- A sample of AI prayers from the last p_days days, in random order. No account, names hidden.
create function public.admin_ai_sample(p_days int default 7, p_limit int default 30)
returns table (
  prayer_date date,
  verse_category text,
  verse_ref text,
  prayer text,
  step text,
  rating smallint,
  rating_note text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
    select p.prayer_date, p.verse_category, p.verse_ref,
           public.hide_names(p.prayer, n.names), public.hide_names(p.step, n.names),
           p.rating, public.hide_names(p.rating_note, n.names)
    from public.prayers p
    cross join lateral (
      select array_append(coalesce(pr.children_names, '{}'), pr.first_name) as names
      from public.profiles pr where pr.id = p.user_id
    ) n
    where p.source = 'ai' and p.created_at > now() - make_interval(days => greatest(1, least(p_days, 90)))
    order by random()
    limit greatest(1, least(p_limit, 100));
end;
$$;

-- Every prayer marked "Not quite" (AI or pre-written), newest first, with her note. No account, names hidden.
create function public.admin_not_quite(p_days int default 30)
returns table (
  prayer_date date,
  source text,
  verse_category text,
  verse_ref text,
  prayer text,
  step text,
  rating_note text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
    select p.prayer_date, p.source, p.verse_category, p.verse_ref,
           public.hide_names(p.prayer, n.names), public.hide_names(p.step, n.names), public.hide_names(p.rating_note, n.names)
    from public.prayers p
    cross join lateral (
      select array_append(coalesce(pr.children_names, '{}'), pr.first_name) as names
      from public.profiles pr where pr.id = p.user_id
    ) n
    where p.rating = -1 and p.updated_at > now() - make_interval(days => greatest(1, least(p_days, 365)))
    order by p.updated_at desc
    limit 200;
end;
$$;

-- ---------- Metrics (counts only) ----------
create function public.admin_metrics()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  r jsonb;
begin
  if not public.is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  select jsonb_build_object(
    'signups_total', (select count(*) from public.profiles),
    'signups_7d', (select count(*) from public.profiles where created_at > now() - interval '7 days'),
    'signups_30d', (select count(*) from public.profiles where created_at > now() - interval '30 days'),
    'onboarded', (select count(*) from public.profiles where onboarded_at is not null),
    'trials_started', (select count(*) from public.subscriptions where had_trial),
    'trialing_now', (select count(*) from public.subscriptions where status = 'trialing'),
    'paying_monthly', (select count(*) from public.subscriptions where status in ('active', 'past_due') and plan = 'monthly'),
    'paying_yearly', (select count(*) from public.subscriptions where status in ('active', 'past_due') and plan = 'yearly'),
    'paying_founding', (select count(*) from public.subscriptions where status in ('active', 'past_due') and plan = 'founding'),
    'cancelling', (select count(*) from public.subscriptions where cancel_at_period_end and status in ('active', 'trialing', 'past_due')),
    'cancelled', (select count(*) from public.subscriptions where status = 'canceled'),
    'gifts_sold', (select count(*) from public.membership_codes where kind = 'gift'),
    'gifts_redeemed', (select count(*) from public.membership_codes where kind = 'gift' and redeemed_by is not null),
    'church_codes', (select count(*) from public.membership_codes where kind = 'church'),
    'church_redeemed', (select count(*) from public.membership_codes where kind = 'church' and redeemed_by is not null),
    'code_years_active', (select count(*) from public.code_memberships where ends_at > now())
  ) into r;
  return r;
end;
$$;

revoke execute on function public.admin_set_verse(text, text, boolean), public.admin_approve_category(text, boolean),
  public.admin_ai_sample(int, int), public.admin_not_quite(int), public.admin_metrics() from public, anon;
grant execute on function public.admin_set_verse(text, text, boolean), public.admin_approve_category(text, boolean),
  public.admin_ai_sample(int, int), public.admin_not_quite(int), public.admin_metrics() to authenticated;
