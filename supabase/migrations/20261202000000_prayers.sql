-- Scepter: daily prayers and AI usage (Milestone 3)
--
-- prayers: one prayer per user per day (her local date). Written only by the daily-prayer
--   Edge Function (service role). She can read her own and mark them saved or rate them.
--   Her optional typed sentence is NOT stored.
-- ai_calls: one row per AI request, for per-user daily rate limits. Server-only.

create table public.prayers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  prayer_date date not null,
  categories text[] not null default '{}',
  verse_category text not null,
  verse_ref text not null check (char_length(verse_ref) between 3 and 40),
  prayer text not null check (char_length(prayer) between 50 and 2000),
  step text not null check (char_length(step) between 5 and 300),
  source text not null check (source in ('ai', 'fallback')),
  celebration boolean not null default false,
  saved boolean not null default false,
  rating smallint check (rating in (-1, 1)),
  rating_note text check (rating_note is null or char_length(rating_note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, prayer_date)
);

comment on table public.prayers is 'Daily prayers. Private to each user via RLS. Never contains her typed sentence.';

create index prayers_user_verse_idx on public.prayers (user_id, verse_category, verse_ref);
create index prayers_user_saved_idx on public.prayers (user_id) where saved;

create trigger prayers_touch_updated_at
before update on public.prayers
for each row execute function public.touch_updated_at();

alter table public.prayers enable row level security;

create policy "Read own prayers" on public.prayers
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Save or rate own prayers" on public.prayers
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- She may only change these three fields. Creating prayers is the server's job.
revoke all on public.prayers from anon, authenticated;
grant select on public.prayers to authenticated;
grant update (saved, rating, rating_note) on public.prayers to authenticated;

create table public.ai_calls (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('prayer', 'check', 'crisis')),
  created_at timestamptz not null default now()
);

create index ai_calls_user_time_idx on public.ai_calls (user_id, created_at desc);

-- Server-only: RLS on with no policies, and no table privileges for app users.
alter table public.ai_calls enable row level security;
revoke all on public.ai_calls from anon, authenticated;
