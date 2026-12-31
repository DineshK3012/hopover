-- Delhi T3 for the pilot, and pilot testers (migration 0020).
\set ON_ERROR_STOP 1
set search_path = public, extensions;
begin;

alter table auth.users add column if not exists phone text;
insert into auth.users (id, aud, role) values
 ('a1111111-0000-4000-8000-0000000000f1','authenticated','authenticated'),
 ('b2222222-0000-4000-8000-0000000000f2','authenticated','authenticated'),
 ('6d000000-0000-4000-8000-000000000001','authenticated','authenticated');
insert into core.accounts (id, state, first_name, birth_date, is_tester) values
 ('a1111111-0000-4000-8000-0000000000f1','active','Tara','1995-01-01', true),
 ('b2222222-0000-4000-8000-0000000000f2','active','Neel','1994-01-01', false);
insert into ops.staff (user_id, roles) values ('6d000000-0000-4000-8000-000000000001', '{support}');

do $$ declare t geo.terminals; begin
  select * into t from geo.terminals where code = 'T3' and airport_id = (select id from geo.airports where iata = 'DEL');
  if t.id is null or t.source <> 'osm' or t.confidence_m < 80 then raise exception 'FAIL: T3 outline'; end if;
  if (select is_live from geo.airports where iata = 'DEL') then raise exception 'FAIL: DEL is live'; end if;
  if (select count(*) from geo.zones where terminal_id = t.id) <> 3
     or not exists (select 1 from geo.zones where terminal_id = t.id and side = 'airside' and pax_area = 'international')
     or not exists (select 1 from geo.zones where terminal_id = t.id and side = 'landside') then raise exception 'FAIL: T3 zones'; end if;
  raise notice 'ok: DEL T3 is there, from OpenStreetMap with a wider margin, three zones, not live';
end $$;

-- Inside T3: a pilot tester is found there, anyone else isn't (DEL isn't live).
set local role authenticated;
set local request.jwt.claims = '{"sub":"a1111111-0000-4000-8000-0000000000f1","role":"authenticated"}';
set local request.jwt.claim.sub = 'a1111111-0000-4000-8000-0000000000f1';
do $$ declare r record; begin
  select * into r from api.locate(28.5556783, 77.0837987, 20);
  if r.airport_iata is distinct from 'DEL' or r.terminal_code <> 'T3' then raise exception 'FAIL: tester not located at T3'; end if;
  if r.attribution <> '© OpenStreetMap contributors' then raise exception 'FAIL: credit %', r.attribution; end if;
  if (select count(*) from jsonb_array_elements(r.zones)) <> 3 then raise exception 'FAIL: zones offered'; end if;
  raise notice 'ok: a pilot tester checks in at T3 and sees the OpenStreetMap credit';
end $$;
set local request.jwt.claims = '{"sub":"b2222222-0000-4000-8000-0000000000f2","role":"authenticated"}';
set local request.jwt.claim.sub = 'b2222222-0000-4000-8000-0000000000f2';
do $$ begin
  if exists (select 1 from api.locate(28.5556783, 77.0837987, 20)) then raise exception 'FAIL: non-tester located at a closed airport'; end if;
  begin
    perform api.check_in(28.5556783, 77.0837987, 20, 'de1a0000-0000-4000-8000-000000000011', now() + interval '1 hour', '{dating}');
    raise exception 'FAIL: non-tester checked in';
  exception when others then if sqlerrm <> 'outside_airport' then raise; end if;
  end;
  raise notice 'ok: anyone else can''t check in at T3 until it goes live';
end $$;

-- Support marks a pilot tester; travellers can't.
do $$ begin
  perform staff.set_tester('b2222222-0000-4000-8000-0000000000f2', true);
  raise exception 'FAIL: a traveller marked a tester';
exception when others then if sqlerrm <> 'not_staff' then raise; end if;
end $$;
set local request.jwt.claims = '{"sub":"6d000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2"}';
set local request.jwt.claim.sub = '6d000000-0000-4000-8000-000000000001';
do $$ begin
  perform staff.set_tester('b2222222-0000-4000-8000-0000000000f2', true);
  if not staff.is_tester('b2222222-0000-4000-8000-0000000000f2') then raise exception 'FAIL: not marked'; end if;
  raise notice 'ok: support marks pilot testers';
end $$;

rollback;
