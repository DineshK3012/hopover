-- Airport data rules (migration 0003): locate, zone validity dates, test airports, closed schemas.
\set ON_ERROR_STOP 1
set search_path = public, extensions;
begin;

insert into geo.airports (id, iata, name, city, country_code, tz, geofence, is_live, source, is_test) values
 ('a0000000-0000-0000-0000-0000000000aa','ZZQ','Test','Test','IN','Asia/Kolkata',
  st_multi(st_makeenvelope(10.0,10.0,10.1,10.1,4326))::geography, true, 'test', true);
insert into geo.terminals (id, airport_id, code, name, geofence, source) values
 ('b0000000-0000-0000-0000-0000000000aa','a0000000-0000-0000-0000-0000000000aa','T1','Test terminal',
  st_multi(st_makeenvelope(10.04,10.04,10.06,10.06,4326))::geography, 'test');
insert into geo.zones (id, terminal_id, side, pax_area, code, label, valid_from, valid_to) values
 ('c0000000-0000-0000-0000-0000000000a1','b0000000-0000-0000-0000-0000000000aa','airside','domestic','A','Now', null, null),
 ('c0000000-0000-0000-0000-0000000000a2','b0000000-0000-0000-0000-0000000000aa','airside','international','B','Future', now() + interval '30 days', null),
 ('c0000000-0000-0000-0000-0000000000a3','b0000000-0000-0000-0000-0000000000aa','airside','domestic','C','Ended', null, now() - interval '1 day');
insert into auth.users (id, aud, role, email) values ('33333333-3333-3333-3333-333333333333','authenticated','authenticated','u3@example.test');
insert into core.accounts (id, state, birth_date) values ('33333333-3333-3333-3333-333333333333','active','1995-01-01');

set local role authenticated;
set local request.jwt.claims = '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}';
set local request.jwt.claim.sub = '33333333-3333-3333-3333-333333333333';

do $$ declare z jsonb; begin
  select zones into z from api.locate(10.05, 10.05, 20);
  if z is null then raise exception 'FAIL: locate found no terminal'; end if;
  if jsonb_array_length(z) <> 1 or z->0->>'code' <> 'A' then raise exception 'FAIL: only the current zone should be listed, got %', z; end if;
  raise notice 'ok: locate lists only current zones';
end $$;

do $$ begin
  if exists (select 1 from api.locate(11.0, 11.0, 20)) then raise exception 'FAIL: locate outside'; end if;
  raise notice 'ok: locate outside returns nothing';
end $$;

do $$ begin
  perform api.check_in(10.05, 10.05, 20, 'c0000000-0000-0000-0000-0000000000a3', now() + interval '1 hour', '{dating}');
  raise exception 'FAIL: ended zone accepted';
exception when others then if sqlerrm <> 'zone_not_in_terminal' then raise; end if; raise notice 'ok: ended zone refused';
end $$;

do $$ begin
  perform api.check_in(10.05, 10.05, 20, 'c0000000-0000-0000-0000-0000000000a1', now() + interval '1 hour', '{}');
  raise exception 'FAIL: no intent accepted';
exception when others then if sqlerrm <> 'no_intent' then raise; end if; raise notice 'ok: check-in needs an intent';
end $$;

do $$ declare n int; begin
  perform api.check_in(10.05, 10.05, 20, 'c0000000-0000-0000-0000-0000000000a1', now() + interval '1 hour', '{networking}');
  select count(*) into n from api.my_session() where zone_code = 'A' and is_test;
  if n <> 1 then raise exception 'FAIL: my_session'; end if;
  perform api.end_session();
  if exists (select 1 from api.my_session()) then raise exception 'FAIL: end_session'; end if;
  raise notice 'ok: check-in, my_session and end_session';
end $$;

do $$ begin
  perform 1 from geo.gates limit 1;
  raise exception 'FAIL: client read geo.gates';
exception when insufficient_privilege then raise notice 'ok: geo tables closed to clients';
end $$;

do $$ begin
  perform core.require_active();
  raise exception 'FAIL: client ran a core function';
exception when insufficient_privilege then raise notice 'ok: core functions closed to clients';
end $$;

reset role;
update geo.airports set is_live = false where id = 'a0000000-0000-0000-0000-0000000000aa';
set local role authenticated;
do $$ begin
  if exists (select 1 from api.locate(10.05, 10.05, 20)) then raise exception 'FAIL: switched-off airport found'; end if;
  raise notice 'ok: switched-off airport is invisible';
end $$;

rollback;
