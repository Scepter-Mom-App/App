-- Scepter: explicit privileges for the server (service_role), used only by Edge Functions.
--
-- Newer Supabase projects do not grant table privileges to service_role automatically, so the
-- daily-prayer function was refused ("permission denied", 42501). Grant exactly what it needs.
--
-- Deliberately NOT granted: any privilege on journal_entries. The server's only way to read
-- journal text is personalization_journal() (personalization on + unlocked entries only).

grant usage on schema public to service_role;

grant select, update on public.profiles to service_role;
grant select, insert, update on public.prayers to service_role;
grant select, insert on public.ai_calls to service_role;

revoke all on public.journal_entries from service_role;
