-- Scepter Milestone 7: Ask for Wisdom (Barbara, 2026-12-06).
-- Her question and the answer are never stored unless she taps Save. Saved answers are private to her.
-- The server keeps nothing but a count in ai_calls (for the 3-a-day limit and AI usage), never text.

create table public.wisdom_saved (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  question text not null check (char_length(question) between 1 and 1000),
  verse_refs text[] not null check (cardinality(verse_refs) between 1 and 3),
  weigh text[] not null check (cardinality(weigh) between 1 and 5),
  prayer text not null check (char_length(prayer) between 1 and 2000),
  help_note text check (help_note is null or char_length(help_note) <= 400),
  created_at timestamptz not null default now()
);
comment on table public.wisdom_saved is 'Wisdom answers she chose to save. Private to her; the server never reads them.';
create index wisdom_saved_user_idx on public.wisdom_saved (user_id, created_at desc);

alter table public.wisdom_saved enable row level security;
create policy "Read own wisdom" on public.wisdom_saved
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Members with consent save wisdom" on public.wisdom_saved
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and public.has_membership((select auth.uid()))
    and public.has_health_consent((select auth.uid()))
  );
create policy "Delete own wisdom" on public.wisdom_saved
  for delete to authenticated using ((select auth.uid()) = user_id);
revoke all on public.wisdom_saved from anon, authenticated, service_role;
grant select, delete on public.wisdom_saved to authenticated;
grant insert (user_id, question, verse_refs, weigh, prayer, help_note) on public.wisdom_saved to authenticated;

-- AI usage now also records wisdom answers (one 'wisdom' row per answer she receives: the daily limit).
alter table public.ai_calls drop constraint ai_calls_kind_check;
alter table public.ai_calls add constraint ai_calls_kind_check check (kind in ('prayer', 'check', 'themes', 'prompts', 'recap', 'wisdom'));
