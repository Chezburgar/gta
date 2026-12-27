-- Heat Island's meeting point. Two browsers can only talk to each other after they
-- have swapped a few lines of connection data, and these tables pass those on. They
-- hold who is on which island right now and mail that is seconds old, nothing else:
-- a player's line goes when they leave or fall silent, and takes its mail with it.
-- Only the heat-meet function touches them: row level security is on, with no policies.

create unlogged table if not exists public.heat_meet_isle (
  code text primary key,
  pub boolean not null,
  off double precision not null default 0,
  born timestamptz not null default now()
);
comment on table public.heat_meet_isle is 'Heat Island game: islands with somebody on them, and how far their clock is shifted.';

create unlogged table if not exists public.heat_meet_who (
  id text primary key,
  isle text not null references public.heat_meet_isle (code) on delete cascade,
  name text not null,
  addr text not null,
  since timestamptz not null default now(),
  seen timestamptz not null default now()
);
create index if not exists heat_meet_who_isle on public.heat_meet_who (isle);
comment on table public.heat_meet_who is 'Heat Island game: who is on which island right now. addr is a hash.';

create unlogged table if not exists public.heat_meet_mail (
  n bigint generated always as identity primary key,
  dst text not null references public.heat_meet_who (id) on delete cascade,
  src text not null,
  d jsonb not null,
  at timestamptz not null default now()
);
create index if not exists heat_meet_mail_dst on public.heat_meet_mail (dst, n);
comment on table public.heat_meet_mail is 'Heat Island game: connection data on its way from one player to another. Two minutes old at most.';

alter table public.heat_meet_isle enable row level security;
alter table public.heat_meet_who enable row level security;
alter table public.heat_meet_mail enable row level security;
revoke all on public.heat_meet_isle, public.heat_meet_who, public.heat_meet_mail from public, anon, authenticated;
grant select, insert, update, delete on public.heat_meet_isle, public.heat_meet_who, public.heat_meet_mail to service_role;

-- A place on an island: the fullest public one with room, or the room asked for.
create or replace function public.heat_meet_enter(p_id text, p_isle text, p_pub boolean, p_name text, p_addr text, p_off double precision) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  v_isle text;
  v_off double precision;
  v_who jsonb;
begin
  perform pg_catalog.pg_advisory_xact_lock(7430118, 1);
  delete from public.heat_meet_who w where w.seen < now() - interval '100 seconds';
  delete from public.heat_meet_isle i where not exists (select 1 from public.heat_meet_who w where w.isle = i.code);
  if (select count(*) from public.heat_meet_who) >= 800 then return jsonb_build_object('err', 'busy'); end if;
  if (select count(*) from public.heat_meet_who w where w.addr = p_addr) >= 16 then return jsonb_build_object('err', 'many'); end if;
  if p_pub then
    select i.code into v_isle from public.heat_meet_isle i join public.heat_meet_who w on w.isle = i.code
      where i.pub group by i.code, i.born having count(*) < 16 order by count(*) desc, i.born limit 1;
  elsif (select count(*) from public.heat_meet_who w where w.isle = p_isle) >= 16 then
    return jsonb_build_object('err', 'full');
  end if;
  v_isle := coalesce(v_isle, p_isle);
  insert into public.heat_meet_isle (code, pub, off) values (v_isle, p_pub, p_off) on conflict (code) do nothing;
  select i.off into v_off from public.heat_meet_isle i where i.code = v_isle;
  select coalesce(jsonb_agg(jsonb_build_array(w.id, w.name) order by w.since), '[]'::jsonb) into v_who from public.heat_meet_who w where w.isle = v_isle and w.seen > now() - interval '65 seconds';
  insert into public.heat_meet_who (id, isle, name, addr) values (p_id, v_isle, p_name, p_addr);
  return jsonb_build_object('isle', v_isle, 'off', v_off, 'now', extract(epoch from clock_timestamp()) + v_off, 'who', v_who);
end $$;

-- A sign of life, together with the mail to send. Somebody who was taken off the list
-- (a laptop that slept) gets their old place back.
create or replace function public.heat_meet_post(p_id text, p_isle text, p_pub boolean, p_name text, p_addr text, p_off double precision, p_got bigint, p_out jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
begin
  -- Letters go out one sender at a time, so that a higher number never shows up before a lower one.
  if jsonb_array_length(p_out) > 0 then perform pg_catalog.pg_advisory_xact_lock(7430118, 1); end if;
  update public.heat_meet_who w set seen = now(), name = p_name where w.id = p_id and w.isle = p_isle;
  if not found then
    perform pg_catalog.pg_advisory_xact_lock(7430118, 1);
    delete from public.heat_meet_who w where w.seen < now() - interval '100 seconds';
    if (select count(*) from public.heat_meet_who w where w.isle = p_isle) >= 16 then return jsonb_build_object('err', 'full'); end if;
    if (select count(*) from public.heat_meet_who w where w.addr = p_addr) >= 16 then return jsonb_build_object('err', 'many'); end if;
    insert into public.heat_meet_isle (code, pub, off) values (p_isle, p_pub, p_off) on conflict (code) do nothing;
    insert into public.heat_meet_who (id, isle, name, addr) values (p_id, p_isle, p_name, p_addr) on conflict (id) do nothing;
  end if;
  delete from public.heat_meet_mail m where (m.dst = p_id and m.n <= p_got) or m.at < now() - interval '2 minutes';
  if jsonb_array_length(p_out) > 0 then
    insert into public.heat_meet_mail (dst, src, d)
      select w.id, p_id, o.v -> 1 from jsonb_array_elements(p_out) with ordinality as o (v, k)
      join public.heat_meet_who w on w.id = o.v ->> 0 and w.isle = p_isle order by o.k;
  end if;
  return jsonb_build_object('who', (select coalesce(jsonb_agg(jsonb_build_array(w.id, w.name) order by w.since), '[]'::jsonb)
    from public.heat_meet_who w where w.isle = p_isle and w.id <> p_id and w.seen > now() - interval '65 seconds'));
end $$;

-- New mail for everybody who is holding the line at the moment.
create or replace function public.heat_meet_look(p_ids text[], p_got bigint[]) returns table (n bigint, dst text, src text, d jsonb)
language sql stable security invoker set search_path = '' as $$
  select m.n, m.dst, m.src, m.d from unnest(p_ids, p_got) as q (id, got)
  join public.heat_meet_mail m on m.dst = q.id and m.n > q.got order by m.n limit 400;
$$;

revoke execute on function public.heat_meet_enter(text, text, boolean, text, text, double precision) from public, anon, authenticated;
revoke execute on function public.heat_meet_post(text, text, boolean, text, text, double precision, bigint, jsonb) from public, anon, authenticated;
revoke execute on function public.heat_meet_look(text[], bigint[]) from public, anon, authenticated;
grant execute on function public.heat_meet_enter(text, text, boolean, text, text, double precision) to service_role;
grant execute on function public.heat_meet_post(text, text, boolean, text, text, double precision, bigint, jsonb) to service_role;
grant execute on function public.heat_meet_look(text[], bigint[]) to service_role;
