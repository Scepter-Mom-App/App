-- Verse approvals (Barbara, 2026-12-13): "Unreviewed verses must never be shown to users. Only verses I've
-- approved go into rotation." She approves each passage together with its "About this verse" line on
-- Admin > Verses. One row per passage (a passage in several topics is approved once). `note` is the line as
-- she approved it: the app shows the line only while it still matches src/data/verse-notes.json word for word.
-- Removing a verse from one topic stays in verse_removals.

create table public.verse_approvals (
  ref text primary key check (char_length(ref) between 3 and 40),
  note text not null default '' check (char_length(note) <= 300),
  approved_at timestamptz not null default now()
);
comment on table public.verse_approvals is 'Passages (with their About this verse line) Barbara approved. Only these are shown.';

alter table public.verse_approvals enable row level security;
create policy "Anyone signed in reads verse approvals" on public.verse_approvals for select to authenticated using (true);
create policy "Server reads verse approvals" on public.verse_approvals for select to service_role using (true);
revoke all on public.verse_approvals from anon, authenticated, service_role;
grant select on public.verse_approvals to authenticated, service_role;

-- p_items: [{"ref": "Psalm 23:1", "note": "David, once a shepherd himself, ..."}, ...] (one or a whole topic).
create function public.admin_approve_verses(p_items jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 200 then
    raise exception 'bad list' using errcode = '22023';
  end if;
  insert into public.verse_approvals (ref, note)
  select i->>'ref', coalesce(i->>'note', '') from jsonb_array_elements(p_items) i
  on conflict (ref) do update set note = excluded.note, approved_at = now();
end;
$$;

create function public.admin_unapprove_verse(p_ref text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  delete from public.verse_approvals where ref = p_ref;
end;
$$;

revoke all on function public.admin_approve_verses(jsonb), public.admin_unapprove_verse(text) from public, anon;
grant execute on function public.admin_approve_verses(jsonb), public.admin_unapprove_verse(text) to authenticated;
