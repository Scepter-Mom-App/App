-- Scepter: membership rules (Barbara, 2026-12-02)
--
-- Journal:
--   * Not yet a member        -> journal locked (nothing to read yet, cannot write)
--   * Trial or paying member  -> full journal
--   * Membership ended        -> read and delete only; no new entries, no changes
-- Founding offer: closes automatically after 500 founding members.

-- Does this user currently have membership (trial, active, or a payment being retried)?
create function public.has_membership(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.subscriptions s
    where s.user_id = p_user and s.status in ('trialing', 'active', 'past_due')
  )
$$;

revoke execute on function public.has_membership(uuid) from public, anon;
grant execute on function public.has_membership(uuid) to authenticated, service_role;

-- Writing and changing journal entries now also requires membership.
-- Reading and deleting her own entries stay allowed always.
drop policy "Write own journal" on public.journal_entries;
drop policy "Edit own journal" on public.journal_entries;

create policy "Members write own journal" on public.journal_entries
  for insert to authenticated
  with check ((select auth.uid()) = user_id and public.has_membership((select auth.uid())));

create policy "Members edit own journal" on public.journal_entries
  for update to authenticated
  using ((select auth.uid()) = user_id and public.has_membership((select auth.uid())))
  with check ((select auth.uid()) = user_id and public.has_membership((select auth.uid())));

-- How many founding-member places remain (of 500). Counts every founding membership that ever
-- started (trial or paid), so a place is not reopened when someone cancels.
create function public.founding_spots_left()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select greatest(0, 500 - (
    select count(*)::integer from public.subscriptions s
    where s.plan = 'founding' and s.status not in ('none', 'incomplete', 'incomplete_expired')
  ))
$$;

revoke execute on function public.founding_spots_left() from public;
grant execute on function public.founding_spots_left() to anon, authenticated, service_role;
