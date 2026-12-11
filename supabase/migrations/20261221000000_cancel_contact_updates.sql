-- Cancellation and rejoin with MailerLite (Barbara, 2026-12-11): when she becomes a member or rejoins, the webhook
-- adds her to "Members" if she ticked "Send me prayers and updates by email". cancel_contact now also says whether
-- she did (profiles.email_updates_at). Still server only.
create or replace function public.cancel_contact(p_user uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('email', u.email, 'first_name', p.first_name, 'timezone', p.timezone,
                            'email_updates', p.email_updates_at is not null)
  from auth.users u left join public.profiles p on p.id = u.id
  where u.id = p_user
$$;
revoke execute on function public.cancel_contact(uuid) from public, anon, authenticated;
grant execute on function public.cancel_contact(uuid) to service_role;
