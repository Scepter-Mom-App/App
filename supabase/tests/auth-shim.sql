-- TEST ONLY. Recreates the small part of Supabase that our migrations rely on
-- (roles, auth.users, auth.uid(), default grants), so RLS can be tested against
-- plain Postgres locally and in GitHub Actions. Never run this on Supabase.

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if;
end $$;

drop schema if exists auth cascade;
drop schema if exists public cascade;
create schema auth;
create schema public;

create table auth.users (
  id uuid primary key,
  email text unique
);

-- Sign-in sessions, as on Supabase (just enough for admin_sign_out_everyone()).
create table auth.sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete cascade
);
create table auth.refresh_tokens (
  id bigserial primary key,
  token text,
  user_id text,
  session_id uuid references auth.sessions (id) on delete cascade
);

-- Same logic as Supabase's auth.uid(): the "sub" claim of the request's JWT.
create function auth.uid() returns uuid
language sql stable
as $$
  select nullif(
    coalesce(
      current_setting('request.jwt.claim.sub', true),
      (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
    ),
    ''
  )::uuid
$$;

grant usage on schema auth, public to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;

-- Supabase grants broad table privileges by default; RLS and our explicit
-- revokes are what actually protect data. Reproduce that so tests are honest.
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant all on functions to anon, authenticated;
-- Like newer Supabase projects, service_role gets NO automatic table privileges: every server
-- permission must be granted explicitly in a migration (this hid a real bug once).
-- service_role bypasses RLS, as on Supabase.
alter role service_role bypassrls;
