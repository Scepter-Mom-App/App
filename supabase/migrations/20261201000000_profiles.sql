-- Scepter: user profiles (Milestone 2)
--
-- One row per user, created automatically when she signs up.
-- Privacy: Row Level Security means each user can read and change ONLY her own row.
-- Column privileges limit which fields the app may change at all.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  first_name text check (first_name is null or char_length(btrim(first_name)) between 1 and 60),
  -- Ids must match src/data/categories.ts (a test keeps them in sync).
  heart_categories text[] not null default '{}' check (
    heart_categories <@ array[
      'money', 'loneliness', 'co-parenting', 'exhaustion', 'kids', 'fear', 'mom-guilt',
      'strength', 'decision', 'win', 'gratitude', 'rest', 'something-else'
    ]::text[]
  ),
  -- Used only inside prayers, never shown elsewhere.
  children_names text[] not null default '{}' check (cardinality(children_names) <= 10),
  reminder_time time not null default '06:30',
  timezone text not null default 'America/New_York' check (char_length(timezone) between 1 and 64),
  -- Journal personalization is OFF until she turns it on.
  personalization_enabled boolean not null default false,
  onboarded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.profiles is 'One row per user. Private to that user via RLS.';
comment on column public.profiles.children_names is 'Used only inside generated prayers. Never displayed elsewhere.';

-- Keep updated_at current.
create function public.touch_updated_at() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_touch_updated_at
before update on public.profiles
for each row execute function public.touch_updated_at();

-- Create her profile row the moment her account is created.
create function public.handle_new_user() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id) on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- Row Level Security: on, and enforced.
alter table public.profiles enable row level security;

create policy "Read own profile" on public.profiles
  for select to authenticated
  using ((select auth.uid()) = id);

create policy "Create own profile" on public.profiles
  for insert to authenticated
  with check ((select auth.uid()) = id);

create policy "Update own profile" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- No delete policy: account deletion happens through a secure server function (Milestone 10).

-- Column privileges: signed-out visitors get nothing; signed-in users may only
-- touch the fields the app actually edits.
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant insert (id, first_name, heart_categories, children_names, reminder_time, timezone, personalization_enabled, onboarded_at)
  on public.profiles to authenticated;
grant update (first_name, heart_categories, children_names, reminder_time, timezone, personalization_enabled, onboarded_at)
  on public.profiles to authenticated;

revoke execute on function public.handle_new_user() from public, anon, authenticated;
