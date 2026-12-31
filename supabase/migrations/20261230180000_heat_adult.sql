-- Heat Island: the password for grown-up voice lines lives in the project's vault
-- (encrypted), under the name heat_adult_code. Only the heat-adult function asks for it.
create or replace function public.heat_adult_code() returns text
language sql stable security definer set search_path = '' as $$
  select s.decrypted_secret from vault.decrypted_secrets s where s.name = 'heat_adult_code' order by s.updated_at desc limit 1;
$$;
revoke execute on function public.heat_adult_code() from public, anon, authenticated;
grant execute on function public.heat_adult_code() to service_role;
