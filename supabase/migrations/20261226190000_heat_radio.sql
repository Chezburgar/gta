-- Heat Island radio. One row holds the station list, one small table slows down
-- anyone guessing the code, and one bucket holds the songs. Only the heat-radio
-- function touches the tables: row level security is on and there are no policies.

create table if not exists public.heat_radio (
  id smallint primary key default 1 check (id = 1),
  rev integer not null default 0,
  doc jsonb not null default '{"stations": null}'::jsonb check (octet_length(doc::text) < 600000),
  saved_at timestamptz
);
comment on table public.heat_radio is 'Heat Island game: the radio stations every player hears. Written by the heat-radio function only.';
insert into public.heat_radio (id) values (1) on conflict (id) do nothing;

create table if not exists public.heat_radio_tries (
  who text primary key,
  n integer not null default 0,
  since timestamptz not null default now(),
  good timestamptz
);
comment on table public.heat_radio_tries is 'Heat Island game: how often an address (hashed) has guessed the radio code lately.';

alter table public.heat_radio enable row level security;
alter table public.heat_radio_tries enable row level security;
revoke all on public.heat_radio, public.heat_radio_tries from public, anon, authenticated;
grant select, insert, update on public.heat_radio to service_role;
grant select, insert, update, delete on public.heat_radio_tries to service_role;

-- Counts a guess. False once somebody has had ten in a quarter of an hour, or when
-- strangers together have had three hundred. Whoever got it right lately is no stranger.
create or replace function public.heat_radio_try(p_who text) returns boolean
language plpgsql security invoker set search_path = '' as $$
declare
  v_n integer;
  v_good timestamptz;
  v_all bigint;
begin
  delete from public.heat_radio_tries t
    where t.since < now() - interval '15 minutes' and (t.good is null or t.good < now() - interval '60 days');
  insert into public.heat_radio_tries as t (who, n, since) values (left(p_who, 64), 1, now())
    on conflict (who) do update set
      n = case when t.since < now() - interval '15 minutes' then 1 else t.n + 1 end,
      since = case when t.since < now() - interval '15 minutes' then now() else t.since end
    returning t.n, t.good into v_n, v_good;
  if v_n > 10 then return false; end if;
  if v_good is null then
    select coalesce(sum(t.n), 0) into v_all from public.heat_radio_tries t where t.good is null and t.since > now() - interval '15 minutes';
    if v_all > 300 then return false; end if;
  end if;
  return true;
end $$;
revoke execute on function public.heat_radio_try(text) from public, anon, authenticated;
grant execute on function public.heat_radio_try(text) to service_role;

-- Anyone may listen. Nobody but the function can add or remove a file, because no
-- policy on storage.objects mentions this bucket.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('heat-radio', 'heat-radio', true, 52428800, array['audio/mpeg', 'audio/mp4', 'audio/aac', 'audio/ogg', 'audio/wav', 'audio/webm', 'audio/flac'])
on conflict (id) do nothing;
