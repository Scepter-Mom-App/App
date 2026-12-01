-- Scepter: mark a daily prayer as answered, with an optional note (Barbara, 2026-12-01).
alter table public.prayers
  add column answered_at timestamptz,
  add column answered_note text check (answered_note is null or char_length(answered_note) <= 1000);

create index prayers_answered_idx on public.prayers (user_id, answered_at desc) where answered_at is not null;

grant update (answered_at, answered_note) on public.prayers to authenticated;
