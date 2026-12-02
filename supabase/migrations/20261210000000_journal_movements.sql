-- Scepter: the daily entry in four movements (Barbara, 2026-12-02).
--   Come ("How are you, honestly?"), Linger (a word from today's verse), Ask or Thank, Rise.
-- * More than one entry per day is allowed.
-- * Her answers are kept together in `body` (so highlighting, export, search and personalization keep
--   working); `sections` records which part of `body` answers which prompt.
-- * Highlighted words and prayer requests get their own private tables.

alter table public.journal_entries drop constraint journal_entries_user_id_entry_date_key;

alter table public.journal_entries
  add column mode text not null default 'free' check (mode in ('today', 'story', 'free')),
  add column kind text check (kind in ('ask', 'thank')),
  add column linger_word text check (linger_word is null or char_length(linger_word) <= 120),
  add column categories text[] not null default '{}' check (cardinality(categories) <= 13),
  -- [{ "key": "come" | "linger" | "ask" | "thank" | "rise", "prompt": "...", "length": n }, ...]
  add column sections jsonb check (sections is null or (jsonb_typeof(sections) = 'array' and jsonb_array_length(sections) <= 4));

comment on column public.journal_entries.sections is 'Which part of body answers which prompt (lengths, in order, joined by a blank line). Null for free writing.';

create index journal_user_created_idx on public.journal_entries (user_id, created_at desc);

grant insert (mode, kind, linger_word, categories, sections), update (sections) on public.journal_entries to authenticated;

-- Her collection of highlighted words (Linger).
create table public.highlighted_words (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  entry_id uuid references public.journal_entries (id) on delete cascade,
  word text not null check (char_length(word) between 1 and 120),
  verse_ref text not null check (char_length(verse_ref) <= 40),
  created_at timestamptz not null default now()
);
comment on table public.highlighted_words is 'Words she tapped in a verse while journaling. Private to her.';
create index highlighted_words_user_idx on public.highlighted_words (user_id, created_at desc);

alter table public.highlighted_words enable row level security;
create policy "Read own words" on public.highlighted_words
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Members with consent save words" on public.highlighted_words
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and public.has_membership((select auth.uid()))
    and public.has_health_consent((select auth.uid()))
    and (entry_id is null or exists (select 1 from public.journal_entries e where e.id = entry_id and e.user_id = (select auth.uid())))
  );
create policy "Delete own words" on public.highlighted_words
  for delete to authenticated using ((select auth.uid()) = user_id);
revoke all on public.highlighted_words from anon, authenticated, service_role;
grant select, delete on public.highlighted_words to authenticated;
grant insert (user_id, entry_id, word, verse_ref) on public.highlighted_words to authenticated;

-- Her prayer requests ("Mark as prayer request" in Ask).
create table public.prayer_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  entry_id uuid references public.journal_entries (id) on delete set null,
  body text not null check (char_length(body) between 1 and 2000),
  answered_at timestamptz,
  answered_note text check (answered_note is null or char_length(answered_note) <= 1000),
  created_at timestamptz not null default now()
);
comment on table public.prayer_requests is 'What she is asking God for, marked by her. Private to her. Locked-entry requests are never sent to AI.';
create index prayer_requests_user_idx on public.prayer_requests (user_id, created_at desc);

alter table public.prayer_requests enable row level security;
create policy "Read own requests" on public.prayer_requests
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Members with consent add requests" on public.prayer_requests
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and public.has_membership((select auth.uid()))
    and public.has_health_consent((select auth.uid()))
    and (entry_id is null or exists (select 1 from public.journal_entries e where e.id = entry_id and e.user_id = (select auth.uid())))
  );
create policy "Members with consent update requests" on public.prayer_requests
  for update to authenticated
  using ((select auth.uid()) = user_id and public.has_membership((select auth.uid())) and public.has_health_consent((select auth.uid())))
  with check ((select auth.uid()) = user_id and public.has_membership((select auth.uid())) and public.has_health_consent((select auth.uid())));
create policy "Delete own requests" on public.prayer_requests
  for delete to authenticated using ((select auth.uid()) = user_id);
revoke all on public.prayer_requests from anon, authenticated, service_role;
grant select, delete on public.prayer_requests to authenticated;
grant insert (user_id, entry_id, body) on public.prayer_requests to authenticated;
grant update (body, answered_at, answered_note) on public.prayer_requests to authenticated;

-- AI usage now also records journal prompt writing (My Story / daily variety).
alter table public.ai_calls drop constraint ai_calls_kind_check;
alter table public.ai_calls add constraint ai_calls_kind_check check (kind in ('prayer', 'check', 'themes', 'prompts'));
