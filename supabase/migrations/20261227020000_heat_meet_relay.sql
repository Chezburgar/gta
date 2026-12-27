-- Heat Island: the relay's password can live in the project's vault (encrypted), under
-- the name heat_turn_password. Only the heat-meet function can ask for it. The secret
-- HEAT_TURN_PASSWORD of the edge functions comes first, if there is one.
create or replace function public.heat_meet_relay() returns text
language sql stable security definer set search_path = '' as $$
  select s.decrypted_secret from vault.decrypted_secrets s where s.name = 'heat_turn_password' order by s.updated_at desc limit 1;
$$;
revoke execute on function public.heat_meet_relay() from public, anon, authenticated;
grant execute on function public.heat_meet_relay() to service_role;
