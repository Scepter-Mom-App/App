-- Emergency switches (Barbara, 2026-12-18, cyber incident response plan).
-- One row. Read by everyone (the app checks maintenance before sign-in; the server functions check ai_off).
-- Changed only by Barbara on Admin › Switches, through the functions below.
--   ai_off:      AI writing stops. Daily prayers use the backup prayers, journal prompts the library, look-backs and
--                wisdom their fixed lines. The journal safety check keeps using AI.
--   maintenance: the app shows a short "back soon" page; help (/support), the legal pages and /admin stay open.

create table public.app_switches (
  id int primary key default 1 check (id = 1),
  ai_off boolean not null default false,
  maintenance boolean not null default false,
  updated_at timestamptz not null default now()
);
comment on table public.app_switches is 'Emergency switches (one row): AI writing off, maintenance page. Changed only by admins.';
insert into public.app_switches (id) values (1);

alter table public.app_switches enable row level security;
create policy "Anyone reads the switches" on public.app_switches for select to anon, authenticated using (true);
create policy "Server reads the switches" on public.app_switches for select to service_role using (true);

revoke all on public.app_switches from anon, authenticated, service_role;
grant select on public.app_switches to anon, authenticated, service_role;

create function public.admin_set_switch(p_name text, p_on boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_name = 'ai_off' then
    update public.app_switches set ai_off = p_on, updated_at = now() where id = 1;
  elsif p_name = 'maintenance' then
    update public.app_switches set maintenance = p_on, updated_at = now() where id = 1;
  else
    raise exception 'unknown switch' using errcode = '22023';
  end if;
end;
$$;

-- Signs every account out (Barbara's too): ends every sign-in session, so no one can stay signed in or refresh.
-- A sign-in already open stays valid until its short access pass runs out (about an hour on Supabase).
create function public.admin_sign_out_everyone()
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare n int;
begin
  if not public.is_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  delete from auth.refresh_tokens;
  delete from auth.sessions;
  get diagnostics n = row_count;
  return n;
end;
$$;

revoke all on function public.admin_set_switch(text, boolean), public.admin_sign_out_everyone() from public, anon;
grant execute on function public.admin_set_switch(text, boolean), public.admin_sign_out_everyone() to authenticated;
