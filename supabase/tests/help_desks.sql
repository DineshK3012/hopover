-- Nearest help desk (migration 0011): police before information, own zone first, then walk time;
-- nothing without a trip; closed to signed-out visitors.
\set ON_ERROR_STOP 1
set search_path = public, extensions;
begin;

insert into geo.airports (id, iata, name, city, country_code, tz, geofence, is_live, source, is_test) values
 ('a0000000-0000-0000-0000-0000000000b7','ZZH','Help Test','Test','IN','Asia/Kolkata',
  st_multi(st_makeenvelope(80.0,80.0,80.1,80.1,4326))::geography, true, 'test', true);
insert into geo.terminals (id, airport_id, code, name, geofence, source) values
 ('b0000000-0000-0000-0000-0000000000b7','a0000000-0000-0000-0000-0000000000b7','T1','Test terminal',
  st_multi(st_makeenvelope(80.04,80.04,80.06,80.06,4326))::geography, 'test');
insert into geo.zones (id, terminal_id, side, pax_area, code, label) values
 ('c0000000-0000-0000-0000-0000000000b1','b0000000-0000-0000-0000-0000000000b7','airside','domestic','A','Pier A'),
 ('c0000000-0000-0000-0000-0000000000b2','b0000000-0000-0000-0000-0000000000b7','airside','domestic','B','Pier B'),
 ('c0000000-0000-0000-0000-0000000000b3','b0000000-0000-0000-0000-0000000000b7','airside','domestic','C','Pier C'),
 ('c0000000-0000-0000-0000-0000000000b4','b0000000-0000-0000-0000-0000000000b7','airside','international','D','Pier D');
insert into geo.walk_times values
 ('c0000000-0000-0000-0000-0000000000b1','c0000000-0000-0000-0000-0000000000b2', 6),
 ('c0000000-0000-0000-0000-0000000000b1','c0000000-0000-0000-0000-0000000000b3', 9),
 ('c0000000-0000-0000-0000-0000000000b1','c0000000-0000-0000-0000-0000000000b4', 3);
-- information desk in A (my zone), police in B and C; the nearer police desk (B) should win
insert into geo.help_desks (zone_id, kind, landmark, phone) values
 ('c0000000-0000-0000-0000-0000000000b1','info','opposite gate A2', null),
 ('c0000000-0000-0000-0000-0000000000b3','airport_police','end of pier C', null),
 ('c0000000-0000-0000-0000-0000000000b2','airport_police','by security', '+911100000000'),
 -- closer, but behind immigration for a domestic traveller
 ('c0000000-0000-0000-0000-0000000000b4','airport_police','international pier', null);
insert into auth.users (id, aud, role, email) values ('b7000000-0000-4000-8000-000000000001','authenticated','authenticated','h@example.test');
insert into core.accounts (id, state, first_name, birth_date) values ('b7000000-0000-4000-8000-000000000001','active','Hana', now() - interval '30 years');

set local role authenticated;
set local request.jwt.claims = '{"sub":"b7000000-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.jwt.claim.sub = 'b7000000-0000-4000-8000-000000000001';
do $$ begin
  if exists (select 1 from api.help_desk()) then raise exception 'FAIL: a desk without a trip'; end if;
end $$;
reset role;
insert into trip.sessions (account_id, airport_id, terminal_id, zone_id, side, pax_area, live_intents, verified_at, free_until, hard_expires_at)
values ('b7000000-0000-4000-8000-000000000001','a0000000-0000-0000-0000-0000000000b7','b0000000-0000-0000-0000-0000000000b7',
        'c0000000-0000-0000-0000-0000000000b1','airside','domestic','{dating}', now(), now() + interval '1 hour', now() + interval '2 hours');
set local role authenticated;
do $$ declare r record; begin
  select * into r from api.help_desk();
  if r.kind <> 'airport_police' or r.zone_code <> 'B' or r.walk_min <> 6 or r.landmark <> 'by security' or r.country <> 'IN' or r.emergency_number <> '112' then raise exception 'FAIL: desk %', r; end if;
  raise notice 'ok: the nearest police desk in your passenger area comes before an information desk in your own zone';
end $$;
reset role;
delete from geo.help_desks where kind = 'airport_police';
set local role authenticated;
do $$ declare r record; begin
  select * into r from api.help_desk();
  if r.kind <> 'info' or r.zone_code <> 'A' or r.walk_min <> 2 then raise exception 'FAIL: fallback %', r; end if;
  raise notice 'ok: with no police desk, the information desk; nothing without a trip';
end $$;
reset role;
set local role anon;
do $$ begin
  perform api.help_desk();
  raise exception 'FAIL: anon read the help desk';
exception when insufficient_privilege then raise notice 'ok: help desks are for signed-in travellers';
end $$;

rollback;
