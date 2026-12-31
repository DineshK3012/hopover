-- Hopover · pilot at Delhi T3 (plan 12, docs/plans/12-pilot-setup.md).
--
-- Delhi IGI with Terminal 3, kept off for everyone (is_live false) until the data is checked on site.
-- Pilot testers (marked by staff) can check in at an airport that isn't live yet, so the field test can
-- run without opening T3 to the public.
--
-- The T3 outline is OpenStreetMap's: the "Terminal 3", "Terminal 3 Domestic" and "Terminal 3
-- (International)" buildings merged, fetched 31 Dec 2026 (ways 51419058, 51419062, 51419112). It
-- sits in its own source ('osm', ODbL) with the "© OpenStreetMap contributors" credit, which the
-- check-in screen shows, and a wider GPS margin (80 m) until it's verified. Zones are one landside
-- hall and one airside zone each for domestic and international gates, also unverified: piers and
-- gate ranges follow once they're checked at the airport.

-- ---------------------------------------------------------------- pilot testers
alter table core.accounts add column if not exists is_tester boolean not null default false;

-- An airport someone can check in at: live, or not live yet and they're a pilot tester.
create or replace function geo.open_to(a geo.airports, uid uuid) returns boolean
language sql stable set search_path = '' as $$
  select a.is_live or coalesce((select is_tester from core.accounts where id = uid), false);
$$;

-- ---------------------------------------------------------------- data
insert into geo.data_sources (id, name, licence, attribution, url, fetched_at) values
 ('osm', 'OpenStreetMap', 'ODbL-1.0', '© OpenStreetMap contributors', 'https://www.openstreetmap.org/copyright', '2026-12-31T10:28:12Z')
on conflict (id) do update set attribution = excluded.attribution, fetched_at = excluded.fetched_at;

insert into geo.airports (id, iata, icao, name, city, country_code, tz, geofence, is_live, source)
values ('de1a0000-0000-4000-8000-000000000001', 'DEL', 'VIDP', 'Indira Gandhi International', 'New Delhi', 'IN', 'Asia/Kolkata',
        extensions.st_multi(extensions.st_makeenvelope(77.065, 28.535, 77.125, 28.585, 4326))::extensions.geography, false, 'hopover-drawn')
on conflict (iata) do nothing;

insert into geo.terminals (id, airport_id, code, name, geofence, source, confidence_m)
select 'de1a0000-0000-4000-8000-000000000003', a.id, 'T3', 'Terminal 3',
       extensions.st_geomfromtext('MULTIPOLYGON(((77.0877022 28.5528258,77.0884531 28.5516572,77.0902536 28.5489623,77.0897076 28.5490917,77.0874377 28.552501,77.0854944 28.5529631,77.0851076 28.553048,77.0812431 28.5510392,77.0806378 28.5511762,77.0841884 28.5530123,77.0840928 28.5531637,77.0838368 28.5530265,77.0821954 28.5554747,77.0824487 28.5556175,77.0823555 28.5557391,77.0785841 28.5537833,77.0787368 28.5543203,77.0828338 28.5564305,77.0834315 28.5584951,77.0810477 28.5621066,77.0810714 28.562194,77.0813715 28.5623509,77.0838847 28.55854,77.0831983 28.5561759,77.083292 28.5560523,77.0845331 28.5566941,77.0851153 28.5557975,77.0861481 28.5542582,77.0849067 28.5536337,77.0850252 28.553449,77.0877022 28.5528258)))', 4326)::extensions.geography, 'osm', 80
from geo.airports a where a.iata = 'DEL'
on conflict (airport_id, code) do nothing;

insert into geo.zones (id, terminal_id, side, pax_area, code, label, sort)
select z.id::uuid, t.id, z.side::geo.security_side, z.pax::geo.pax_area, z.code, z.label, z.sort
from geo.terminals t join geo.airports a on a.id = t.airport_id,
     (values ('de1a0000-0000-4000-8000-000000000010', 'landside', 'domestic', 'L', 'Check-in hall', 1),
             ('de1a0000-0000-4000-8000-000000000011', 'airside', 'domestic', 'D', 'Domestic gates', 2),
             ('de1a0000-0000-4000-8000-000000000012', 'airside', 'international', 'I', 'International gates', 3)) z(id, side, pax, code, label, sort)
where a.iata = 'DEL' and t.code = 'T3'
on conflict (terminal_id, side, code) do nothing;

-- ---------------------------------------------------------------- locate and check in: testers too
-- Same as migration 0003, with geo.open_to in place of a.is_live, and the outline's credit.
drop function api.locate(double precision, double precision, real);
create function api.locate(p_lat double precision, p_lng double precision, p_accuracy_m real)
returns table (terminal_id uuid, airport_iata text, airport_name text, terminal_code text, terminal_name text,
               is_test boolean, zones jsonb, attribution text)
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
                   from geo.zones z where z.terminal_id = t.id and geo.zone_is_current(z)), '[]'::jsonb),
         (select ds.attribution from geo.data_sources ds where ds.id = t.source)
  from geo.terminals t join geo.airports a on a.id = t.airport_id
  where geo.open_to(a, uid) and extensions.st_dwithin(t.geofence, pt, greatest(p_accuracy_m, t.confidence_m))
  order by extensions.st_distance(t.geofence, pt)
  limit 1;
end $$;

create or replace function api.check_in(
  p_lat double precision, p_lng double precision, p_accuracy_m real,
  p_zone_id uuid, p_free_until timestamptz, p_intents core.intent[])
returns uuid language plpgsql security definer set search_path = '' as $$
declare uid uuid := core.require_active(); pt extensions.geography; t geo.terminals; z geo.zones; sid uuid;
begin
  if p_accuracy_m > 150 then raise exception 'location_inaccurate'; end if;
  pt := extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography;
  select tt.* into t from geo.terminals tt join geo.airports a on a.id = tt.airport_id
   where geo.open_to(a, uid) and extensions.st_dwithin(tt.geofence, pt, greatest(p_accuracy_m, tt.confidence_m))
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

-- ---------------------------------------------------------------- staff: mark pilot testers
create or replace function staff.set_tester(p_account uuid, p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := core.require_staff(array['operations', 'support']::ops.staff_role[]);
begin
  update core.accounts set is_tester = p_on where id = p_account;
  if not found then raise exception 'no_account'; end if;
  perform core.staff_audit(uid, case when p_on then 'tester_added' else 'tester_removed' end, 'account:' || p_account);
end $$;

-- For the support view's switch.
create or replace function staff.is_tester(p_account uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select is_tester from core.accounts where id = p_account and core.require_staff(array['operations', 'support']::ops.staff_role[]) is not null;
$$;

revoke all on function geo.open_to(geo.airports, uuid) from public, anon, authenticated;
revoke all on function api.locate(double precision, double precision, real), staff.set_tester(uuid, boolean), staff.is_tester(uuid) from public, anon;
grant execute on function api.locate(double precision, double precision, real), staff.set_tester(uuid, boolean), staff.is_tester(uuid) to authenticated;
