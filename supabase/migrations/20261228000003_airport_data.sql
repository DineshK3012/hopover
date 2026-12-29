-- Hopover · airport data additions (docs/research/research-airport-data.md, 28 Dec 2026)
-- Our own drawn geofences stay separate from any OSM-derived layer; every row says where it came from.
set search_path = public, extensions;

create table geo.data_sources (
  id          text primary key,                                -- 'hopover-drawn', 'ourairports', 'osm'
  name        text not null,
  licence     text not null,                                   -- 'proprietary', 'public-domain', 'ODbL-1.0'
  attribution text,                                            -- shown in the app's About screen when set
  url         text,
  fetched_at  timestamptz
);
insert into geo.data_sources (id, name, licence, attribution, url) values
 ('hopover-drawn', 'Drawn by Hopover (satellite, AAI charts, GPS walks)', 'proprietary', null, null),
 ('ourairports', 'OurAirports', 'public-domain', null, 'https://ourairports.com/data/'),
 ('test', 'Synthetic test airport (local only)', 'proprietary', null, null);

alter table geo.airports
  add column source text not null default 'hopover-drawn' references geo.data_sources(id),
  add column ourairports_id int,
  add column is_test boolean not null default false,          -- fake airports for home testing
  add column verified_at timestamptz;

alter table geo.terminals
  add column source text not null default 'hopover-drawn' references geo.data_sources(id),
  add column confidence_m smallint not null default 50,       -- how far GPS may be off at the edge
  add column verified_at timestamptz;

alter table geo.zones
  add column pier text,                                        -- 'C'
  add column valid_from timestamptz,                           -- Pier C turned international in Sept 2026
  add column valid_to timestamptz,
  add constraint zones_valid_range check (valid_to is null or valid_from is null or valid_to > valid_from);

create table geo.gates (
  id          uuid primary key default gen_random_uuid(),
  terminal_id uuid not null references geo.terminals(id) on delete cascade,
  zone_id     uuid references geo.zones(id) on delete set null,
  ref         text not null,                                   -- '42', '42A'
  pier        text,
  point       geography(point, 4326),                          -- optional; never sent to clients
  source      text not null default 'hopover-drawn' references geo.data_sources(id),
  unique (terminal_id, ref)
);

create or replace function geo.zone_is_current(z geo.zones) returns boolean
language sql stable set search_path = '' as $$
  select (z.valid_from is null or z.valid_from <= now()) and (z.valid_to is null or z.valid_to > now());
$$;

-- ---------------------------------------------------------------- locate (FR-02.2, FR-02.3)
-- Which terminal is this fix in, and which zones can the traveller pick? Returns no coordinates.
create or replace function api.locate(p_lat double precision, p_lng double precision, p_accuracy_m real)
returns table (terminal_id uuid, airport_iata text, airport_name text, terminal_code text, terminal_name text,
               is_test boolean, zones jsonb)
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid(); pt extensions.geography;
begin
  if uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if p_accuracy_m > 150 then raise exception 'location_inaccurate'; end if;
  pt := extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography;
  return query
  select t.id, a.iata::text, a.name, t.code, t.name, a.is_test,
         coalesce((select jsonb_agg(jsonb_build_object('id', z.id, 'code', z.code, 'label', z.label,
                                    'side', z.side, 'pax_area', z.pax_area, 'pier', z.pier) order by z.sort, z.code)
                   from geo.zones z where z.terminal_id = t.id and geo.zone_is_current(z)), '[]'::jsonb)
  from geo.terminals t join geo.airports a on a.id = t.airport_id
  where a.is_live and extensions.st_dwithin(t.geofence, pt, greatest(p_accuracy_m, t.confidence_m))
  order by extensions.st_distance(t.geofence, pt)
  limit 1;
end $$;

-- check_in now also needs a live airport and a zone that is current today.
create or replace function api.check_in(
  p_lat double precision, p_lng double precision, p_accuracy_m real,
  p_zone_id uuid, p_free_until timestamptz, p_intents core.intent[])
returns uuid language plpgsql security definer set search_path = '' as $$
declare uid uuid := core.require_active(); pt extensions.geography; t geo.terminals; z geo.zones; sid uuid;
begin
  if p_accuracy_m > 150 then raise exception 'location_inaccurate'; end if;
  pt := extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography;
  select tt.* into t from geo.terminals tt join geo.airports a on a.id = tt.airport_id
   where a.is_live and extensions.st_dwithin(tt.geofence, pt, greatest(p_accuracy_m, tt.confidence_m))
   order by extensions.st_distance(tt.geofence, pt) limit 1;
  if t.id is null then raise exception 'outside_airport'; end if;
  select * into z from geo.zones where id = p_zone_id and terminal_id = t.id;
  if z.id is null or not geo.zone_is_current(z) then raise exception 'zone_not_in_terminal'; end if;
  if p_free_until <= now() + interval '10 minutes' or p_free_until > now() + interval '6 hours' then
    raise exception 'bad_free_window'; end if;
  if coalesce(array_length(p_intents, 1), 0) = 0 then raise exception 'no_intent'; end if;

  update trip.sessions set state = 'ended', ended_at = now()
   where account_id = uid and state in ('active','hidden');
  insert into trip.sessions (account_id, airport_id, terminal_id, zone_id, side, pax_area, live_intents,
                             verified_at, verify_accuracy_m, free_until, hard_expires_at)
  values (uid, t.airport_id, t.id, z.id, z.side, z.pax_area, p_intents, now(), p_accuracy_m,
          p_free_until, now() + interval '6 hours')
  returning id into sid;
  insert into ops.audit_events(actor, action, target) values ('user:'||uid, 'check_in', 'session:'||sid);
  return sid;
end $$;

-- ---------------------------------------------------------------- my session
create or replace function api.my_session()
returns table (airport_iata text, terminal_code text, terminal_name text, zone_code text, zone_label text,
               free_until timestamptz, live_intents core.intent[], is_test boolean)
language sql stable security definer set search_path = '' as $$
  select a.iata::text, t.code, t.name, z.code, z.label, s.free_until, s.live_intents, a.is_test
  from trip.sessions s
  join geo.terminals t on t.id = s.terminal_id
  join geo.airports a on a.id = s.airport_id
  join geo.zones z on z.id = s.zone_id
  where s.account_id = auth.uid() and s.state = 'active'
    and s.free_until > now() and s.hard_expires_at > now();
$$;

create or replace function api.end_session() returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := core.require_active();
begin
  update trip.sessions set state = 'ended', ended_at = now() where account_id = uid and state in ('active','hidden');
end $$;

revoke all on function api.locate(double precision, double precision, real), api.my_session(), api.end_session(),
  api.check_in(double precision, double precision, real, uuid, timestamptz, core.intent[]) from public, anon;
grant execute on function api.locate(double precision, double precision, real), api.my_session(), api.end_session(),
  api.check_in(double precision, double precision, real, uuid, timestamptz, core.intent[]) to authenticated;
revoke all on function geo.zone_is_current(geo.zones) from public, anon, authenticated;

-- ---------------------------------------------------------------- types used in api signatures
-- PostgREST needs USAGE on a schema to read the enum types in api function arguments
-- (core.intent, safety.report_reason). Tables there stay closed (no grants), and no function
-- outside `api` is executable by clients.
do $$ declare s text; begin
  foreach s in array array['core','geo','trip','social','safety','partner','finance','ops'] loop
    execute format('revoke execute on all functions in schema %I from public, anon, authenticated', s);
    execute format('alter default privileges in schema %I revoke execute on functions from public, anon, authenticated', s);
  end loop;
end $$;
grant usage on schema core, safety to authenticated;
