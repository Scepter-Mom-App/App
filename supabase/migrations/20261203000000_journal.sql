-- Scepter: prayer journal (Milestone 4)
--
-- Her journal is sacred:
-- * RLS: only she can read or change her entries. No admin policy exists, ever.
-- * Locked entries never leave the database: the ONLY way the server reads journal text is
--   personalization_journal(), which returns nothing locked and nothing at all unless she has
--   turned personalization on. Server code must never select from journal_entries directly.
-- * No analytics on journal content.

create table public.journal_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  entry_date date not null,
  prompt text check (prompt is null or char_length(prompt) <= 300),
  verse_ref text check (verse_ref is null or char_length(verse_ref) <= 40),
  body text not null default '' check (char_length(body) <= 20000),
  locked boolean not null default false,
  -- Highlighted ranges: [[start, end], ...] character offsets into body.
  highlights jsonb not null default '[]' check (jsonb_typeof(highlights) = 'array'),
  answered_at timestamptz,
  answered_note text check (answered_note is null or char_length(answered_note) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, entry_date)
);

comment on table public.journal_entries is 'Private journal. Only the owner can read it. Locked entries are never sent to AI.';

create index journal_user_date_idx on public.journal_entries (user_id, entry_date desc);
create index journal_answered_idx on public.journal_entries (user_id, answered_at desc) where answered_at is not null;

create trigger journal_touch_updated_at
before update on public.journal_entries
for each row execute function public.touch_updated_at();

alter table public.journal_entries enable row level security;

create policy "Read own journal" on public.journal_entries
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Write own journal" on public.journal_entries
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Edit own journal" on public.journal_entries
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Delete own journal" on public.journal_entries
  for delete to authenticated using ((select auth.uid()) = user_id);

revoke all on public.journal_entries from anon, authenticated;
grant select, delete on public.journal_entries to authenticated;
grant insert (user_id, entry_date, prompt, verse_ref, body, locked, highlights, answered_at, answered_note)
  on public.journal_entries to authenticated;
grant update (prompt, verse_ref, body, locked, highlights, answered_at, answered_note)
  on public.journal_entries to authenticated;

-- Highlights on saved prayers, too.
alter table public.prayers
  add column highlights jsonb not null default '[]' check (jsonb_typeof(highlights) = 'array');
grant update (highlights) on public.prayers to authenticated;

-- The one door through which the server may read journal text, for personalization.
-- Returns nothing unless she turned personalization on, and never a locked entry.
create function public.personalization_journal(p_user uuid, p_since date)
returns table (entry_date date, body text)
language sql
stable
security definer
set search_path = ''
as $$
  select e.entry_date, e.body
  from public.journal_entries e
  join public.profiles p on p.id = e.user_id
  where e.user_id = p_user
    and p.personalization_enabled
    and not e.locked
    and e.entry_date >= p_since
    and char_length(e.body) > 0
  order by e.entry_date desc
  limit 7
$$;

revoke execute on function public.personalization_journal(uuid, date) from public, anon, authenticated;
grant execute on function public.personalization_journal(uuid, date) to service_role;

-- AI usage now also records the theme summary step.
alter table public.ai_calls drop constraint ai_calls_kind_check;
alter table public.ai_calls add constraint ai_calls_kind_check check (kind in ('prayer', 'check', 'crisis', 'themes'));
