-- Scepter: 18+ and health data consent (Barbara, 2026-12-02: SAFETY AND LEGAL 2 and 3).
--
-- * age_confirmed_at: when she confirmed "I'm 18 or older".
-- * health_consent_at + health_consent_version: when she agreed to the health data consent, and to
--   which version of it. Withdrawing sets both back to null.
-- Without consent she can still choose categories and receive prayers, but cannot write in the journal
-- (enforced here) or send her own words with a prayer (enforced by the daily-prayer function).

alter table public.profiles
  add column age_confirmed_at timestamptz,
  add column health_consent_at timestamptz,
  add column health_consent_version text check (health_consent_version is null or char_length(health_consent_version) <= 40),
  add constraint profiles_consent_pair check ((health_consent_at is null) = (health_consent_version is null));

grant insert (age_confirmed_at, health_consent_at, health_consent_version),
      update (age_confirmed_at, health_consent_at, health_consent_version)
  on public.profiles to authenticated;

create function public.has_health_consent(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.profiles p where p.id = p_user and p.health_consent_at is not null)
$$;

revoke execute on function public.has_health_consent(uuid) from public, anon;
grant execute on function public.has_health_consent(uuid) to authenticated, service_role;

-- Writing and changing journal entries now also needs her consent. Reading and deleting stay allowed.
drop policy "Members write own journal" on public.journal_entries;
drop policy "Members edit own journal" on public.journal_entries;

create policy "Members with consent write own journal" on public.journal_entries
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and public.has_membership((select auth.uid()))
    and public.has_health_consent((select auth.uid()))
  );

create policy "Members with consent edit own journal" on public.journal_entries
  for update to authenticated
  using (
    (select auth.uid()) = user_id
    and public.has_membership((select auth.uid()))
    and public.has_health_consent((select auth.uid()))
  )
  with check (
    (select auth.uid()) = user_id
    and public.has_membership((select auth.uid()))
    and public.has_health_consent((select auth.uid()))
  );
