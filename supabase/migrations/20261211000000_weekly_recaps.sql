-- Scepter: "Your week with God", the Sunday look-back (Barbara, 2026-12-02 and 2026-12-06).
--
-- Only the AI-written parts are stored here (the week word, a short blessing, what she carried, a win,
-- the verse for the week). The pages built from her own rows (a prayer she saved, what God did, her
-- open prayer requests, her highlighted word) are read live on her phone through RLS, so no journal
-- text is ever copied into this table. Stored privately, never shared.

create table public.weekly_recaps (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  -- The Monday that starts the week (Monday to Sunday).
  week_start date not null check (extract(isodow from week_start) = 1),
  word text not null check (char_length(word) between 1 and 40),
  blessing text not null check (char_length(blessing) between 10 and 400),
  themes_title text check (themes_title is null or char_length(themes_title) <= 120),
  themes_body text check (themes_body is null or char_length(themes_body) <= 400),
  win_title text check (win_title is null or char_length(win_title) <= 120),
  win_body text check (win_body is null or char_length(win_body) <= 400),
  verse_ref text not null check (char_length(verse_ref) between 3 and 40),
  verse_category text not null,
  source text not null check (source in ('ai', 'fallback')),
  -- Pages she has opened (keys like 'word', 'carried'), for the dots in the contents list.
  seen_pages text[] not null default '{}' check (cardinality(seen_pages) <= 10),
  created_at timestamptz not null default now(),
  unique (user_id, week_start)
);

comment on table public.weekly_recaps is 'Her weekly look-back (AI-written parts only). Private to her; never shared.';

alter table public.weekly_recaps enable row level security;

create policy "Read own recaps" on public.weekly_recaps
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Mark own pages seen" on public.weekly_recaps
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Delete own recaps" on public.weekly_recaps
  for delete to authenticated using ((select auth.uid()) = user_id);

revoke all on public.weekly_recaps from anon, authenticated, service_role;
grant select, delete on public.weekly_recaps to authenticated;
grant update (seen_pages) on public.weekly_recaps to authenticated;
-- The weekly-recap function writes the week once and reads earlier weeks' verses (no repeats).
grant select, insert on public.weekly_recaps to service_role;

-- AI usage now also records the weekly recap.
alter table public.ai_calls drop constraint ai_calls_kind_check;
alter table public.ai_calls add constraint ai_calls_kind_check check (kind in ('prayer', 'check', 'themes', 'prompts', 'recap'));

-- Whether she wrote that week, and which categories she chose, for the look-back. Unlocked entries
-- only (locked entries are never used for recaps), and never any text: dates and categories alone.
-- The server still has no privilege on journal_entries itself.
create function public.recap_journal_week(p_user uuid, p_start date)
returns table (entry_date date, categories text[])
language sql
stable
security definer
set search_path = ''
as $$
  select e.entry_date, e.categories
  from public.journal_entries e
  where e.user_id = p_user
    and not e.locked
    and e.entry_date between p_start and p_start + 6
  order by e.entry_date desc
$$;

revoke execute on function public.recap_journal_week(uuid, date) from public, anon, authenticated;
grant execute on function public.recap_journal_week(uuid, date) to service_role;
