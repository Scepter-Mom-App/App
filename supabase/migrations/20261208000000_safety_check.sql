-- Scepter: the safety-only check on every entry (Barbara, 2026-12-02: SAFETY AND LEGAL 1).
--
-- Nothing about the check is stored except:
--   * the level for that entry (journal_entries.safety_level, prayers.safety_level), so the same
--     entry doesn't bring up the support screen twice and a Level 1 prayer keeps its quiet line;
--   * an anonymous monthly count of Level 2 support screens shown (no user id, no text).
-- Her text is never stored or logged by the check.

alter table public.journal_entries
  add column safety_level smallint check (safety_level between 0 and 2);
comment on column public.journal_entries.safety_level is
  'Safety-only check result (0, 1 or 2). Used only to decide whether to offer help. Never used for prayers, prompts, recaps, personalization, analytics or marketing.';
grant insert (safety_level), update (safety_level) on public.journal_entries to authenticated;

alter table public.prayers
  add column safety_level smallint check (safety_level between 0 and 1);
comment on column public.prayers.safety_level is
  'Safety level of the sentence she typed (0 or 1; Level 2 never produces a prayer). Only decides the quiet Level 1 line.';

-- The old screening logged each AI crisis check against her account. The new check logs nothing.
delete from public.ai_calls where kind = 'crisis';
alter table public.ai_calls drop constraint ai_calls_kind_check;
alter table public.ai_calls add constraint ai_calls_kind_check check (kind in ('prayer', 'check', 'themes'));

-- Anonymous monthly count of Level 2 support screens shown, for reporting if a state requires it.
create table public.support_screen_counts (
  month date primary key check (extract(day from month) = 1),
  shown integer not null default 0 check (shown >= 0)
);
comment on table public.support_screen_counts is 'Anonymous: how many Level 2 support screens were shown each month. No user ids, no text.';

alter table public.support_screen_counts enable row level security;
-- No policies: nobody reads or writes it directly. Only record_support_shown() adds to it.
revoke all on public.support_screen_counts from anon, authenticated, service_role;

create function public.record_support_shown()
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  insert into public.support_screen_counts as c (month, shown)
  values (date_trunc('month', now())::date, 1)
  on conflict (month) do update set shown = c.shown + 1
$$;

revoke execute on function public.record_support_shown() from public, anon;
grant execute on function public.record_support_shown() to authenticated;
