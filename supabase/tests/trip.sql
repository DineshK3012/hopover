-- Trip lifecycle (migration 0005): flight by hand, hide me, expiry of trips and their likes.
\set ON_ERROR_STOP 1
set search_path = public, extensions;
begin;

insert into geo.airports (id, iata, name, city, country_code, tz, geofence, is_live, source, is_test) values
 ('a0000000-0000-0000-0000-0000000000bb','ZZR','Test','Test','IN','Asia/Kolkata',
  st_multi(st_makeenvelope(20.0,20.0,20.1,20.1,4326))::geography, true, 'test', true);
insert into geo.terminals (id, airport_id, code, name, geofence, source) values
 ('b0000000-0000-0000-0000-0000000000bb','a0000000-0000-0000-0000-0000000000bb','T1','Test terminal',
  st_multi(st_makeenvelope(20.04,20.04,20.06,20.06,4326))::geography, 'test');
insert into geo.zones (id, terminal_id, side, pax_area, code, label) values
 ('c0000000-0000-0000-0000-0000000000b1','b0000000-0000-0000-0000-0000000000bb','airside','domestic','A','Pier A');
insert into auth.users (id, aud, role, email) values
 ('66666666-6666-6666-6666-666666666666','authenticated','authenticated','u6@example.test'),
 ('77777777-7777-7777-7777-777777777777','authenticated','authenticated','u7@example.test');
insert into core.accounts (id, state, birth_date) values
 ('66666666-6666-6666-6666-666666666666','active','1994-01-01'),
 ('77777777-7777-7777-7777-777777777777','active','1993-01-01');
insert into core.profiles (id, account_id, intent, first_name) values
 ('d0000000-0000-0000-0000-000000000006','66666666-6666-6666-6666-666666666666','networking','Six'),
 ('d0000000-0000-0000-0000-000000000007','77777777-7777-7777-7777-777777777777','networking','Seven');

set local role authenticated;
set local request.jwt.claims = '{"sub":"66666666-6666-6666-6666-666666666666","role":"authenticated"}';
set local request.jwt.claim.sub = '66666666-6666-6666-6666-666666666666';

do $$ begin
  perform api.save_flight('6E', '2417', current_date, now() + interval '2 hours');
  raise exception 'FAIL: flight saved with no trip';
exception when others then if sqlerrm <> 'no_live_session' then raise; end if; raise notice 'ok: a flight needs a live trip';
end $$;

select api.check_in(20.05, 20.05, 20, 'c0000000-0000-0000-0000-0000000000b1', now() + interval '3 hours', '{networking}');

do $$ begin
  perform api.save_flight('6E', '2417', current_date + 40, now() + interval '2 hours');
  raise exception 'FAIL: date 40 days out accepted';
exception when others then if sqlerrm <> 'bad_flight_date' then raise; end if; raise notice 'ok: flight date is today to 30 days';
end $$;

do $$ begin
  perform api.save_flight('6E', 'abc', current_date, now() + interval '2 hours');
  raise exception 'FAIL: bad number accepted';
exception when others then if sqlerrm <> 'bad_flight_number' then raise; end if; raise notice 'ok: flight numbers are checked';
end $$;

do $$ declare b timestamptz; s record; begin
  b := api.save_flight('6e', '6E 2417', (now() at time zone 'Asia/Kolkata')::date, now() + interval '2 hours');
  if abs(extract(epoch from b - (now() + interval '90 minutes'))) > 5 then raise exception 'FAIL: boarding %', b; end if;
  select * into s from api.my_session();
  if s.flight <> '6E 2417' then raise exception 'FAIL: flight %', s.flight; end if;
  if abs(extract(epoch from s.free_until - b)) > 1 then raise exception 'FAIL: free time not cut to boarding'; end if;
  raise notice 'ok: flight saved, boarding estimated, free time ends by boarding';
end $$;

do $$ begin
  perform 1 from trip.travel_private;
  raise exception 'FAIL: client read travel data';
exception when insufficient_privilege then raise notice 'ok: travel data closed to clients';
end $$;

do $$ declare s record; begin
  perform api.set_hidden(true);
  select * into s from api.my_session();
  if not s.hidden or s.hidden_at is null then raise exception 'FAIL: not hidden'; end if;
  perform api.set_hidden(false);
  select * into s from api.my_session();
  if s.hidden then raise exception 'FAIL: still hidden'; end if;
  raise notice 'ok: hide and show the trip';
end $$;

do $$ begin
  perform trip.expire_sessions();
  raise exception 'FAIL: client ran the expiry job';
exception when insufficient_privilege then raise notice 'ok: expiry job closed to clients';
end $$;

-- ---- the job ends trips whose time is up, with their pending likes
reset role;
insert into social.likes (from_profile, to_profile, intent, kind, from_session, expires_at, idempotency_key)
select 'd0000000-0000-0000-0000-000000000006', 'd0000000-0000-0000-0000-000000000007', 'networking', 'profile',
       s.id, now() + interval '1 hour', gen_random_uuid()
  from trip.sessions s where s.account_id = '66666666-6666-6666-6666-666666666666' and s.state = 'active';
update trip.sessions set free_until = now() - interval '1 minute', created_at = now() - interval '2 hours'
 where account_id = '66666666-6666-6666-6666-666666666666' and state = 'active';
do $$ declare n int; begin
  n := trip.expire_sessions();
  if n <> 1 then raise exception 'FAIL: expired % trips', n; end if;
  if (select state from trip.sessions where account_id = '66666666-6666-6666-6666-666666666666') <> 'expired' then raise exception 'FAIL: state'; end if;
  if (select state from social.likes where from_profile = 'd0000000-0000-0000-0000-000000000006') <> 'expired' then raise exception 'FAIL: like still pending'; end if;
  raise notice 'ok: time-up trips expire with their pending likes';
end $$;

update trip.travel_private set purge_after = now() - interval '1 minute';
do $$ begin
  perform trip.expire_sessions();
  if exists (select 1 from trip.travel_private) then raise exception 'FAIL: travel data kept'; end if;
  raise notice 'ok: travel data purged after the trip';
end $$;

rollback;
