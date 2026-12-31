-- House rules reminder, mode switch and next opening (migration 0016).
\set ON_ERROR_STOP 1
set search_path = public, extensions;
begin;

insert into geo.airports (id, iata, name, city, country_code, tz, geofence, is_live, source, is_test) values
 ('a0000000-0000-0000-0000-0000000000dd','ZZR','Test','Test','IN','Asia/Kolkata',
  st_multi(st_makeenvelope(35.0,35.0,35.1,35.1,4326))::geography, true, 'test', true);
insert into geo.terminals (id, airport_id, code, name, geofence, source) values
 ('b0000000-0000-0000-0000-0000000000dd','a0000000-0000-0000-0000-0000000000dd','T1','Test terminal',
  st_multi(st_makeenvelope(35.04,35.04,35.06,35.06,4326))::geography, 'test');
insert into geo.zones (id, terminal_id, side, pax_area, code, label) values
 ('c0000000-0000-0000-0000-0000000000d1','b0000000-0000-0000-0000-0000000000dd','airside','domestic','A','Pier A');
insert into geo.venues (id, zone_id, name, category, landmark, min_age, is_public) values
 ('d0000000-0000-0000-0000-0000000000d1','c0000000-0000-0000-0000-0000000000d1','Test Café','cafe','by gate A1',0,true);
insert into geo.venues (id, zone_id, name, category, landmark, min_age, is_public) values
 ('d0000000-0000-0000-0000-0000000000d2','c0000000-0000-0000-0000-0000000000d1','Staff room','cafe',null,0,false);
-- The staff room (not a meetup place) opens in an hour; the café two hours from now, for an hour.
insert into geo.venue_hours (venue_id, dow, opens, closes)
select 'd0000000-0000-0000-0000-0000000000d2', extract(dow from lt)::smallint, date_trunc('minute', lt)::time, date_trunc('minute', lt + interval '1 hour')::time
  from (select (now() + interval '1 hour') at time zone 'Asia/Kolkata' lt) x;
insert into geo.venue_hours (venue_id, dow, opens, closes)
select 'd0000000-0000-0000-0000-0000000000d1', extract(dow from lt)::smallint, date_trunc('minute', lt)::time, date_trunc('minute', lt + interval '1 hour')::time
  from (select (now() + interval '2 hours') at time zone 'Asia/Kolkata' lt) x;

alter table auth.users add column if not exists phone text;
insert into auth.users (id, aud, role) values
 ('a1111111-0000-4000-8000-0000000000d1','authenticated','authenticated'),
 ('b2222222-0000-4000-8000-0000000000d2','authenticated','authenticated');
insert into core.accounts (id, state, first_name, birth_date, house_rules_version, house_rules_accepted_at, rules_reminded_at) values
 ('a1111111-0000-4000-8000-0000000000d1','active','Ola','1995-01-01', 1, now() - interval '200 days', now() - interval '91 days'),
 ('b2222222-0000-4000-8000-0000000000d2','active','Dev','1994-01-01', 1, now() - interval '10 days', now() - interval '10 days');
insert into core.profiles (id, account_id, intent, first_name, gender, show_me, role_title) values
 ('a1111111-0000-4000-8000-00000000d0a1','a1111111-0000-4000-8000-0000000000d1','dating','Ola','woman','{man}', null),
 ('a1111111-0000-4000-8000-00000000d0a2','a1111111-0000-4000-8000-0000000000d1','networking','Ola', null, null, 'Designer'),
 ('b2222222-0000-4000-8000-00000000d0b1','b2222222-0000-4000-8000-0000000000d2','dating','Dev','man','{woman}', null);
-- Ola's dating profile is complete; her networking one has no photo yet.
insert into core.profile_media (id, profile_id, storage_key, position, state)
select ('e0000000-0000-4000-8000-0000000000d' || n)::uuid, 'a1111111-0000-4000-8000-00000000d0a1',
       'a1111111-0000-4000-8000-0000000000d1/p' || n || '.jpg', n, 'pending_review' from generate_series(0, 2) n;
insert into core.profile_prompts (profile_id, prompt_id, answer, position)
select 'a1111111-0000-4000-8000-00000000d0a1', id, 'Answer ' || id, (row_number() over (order by id) - 1)::smallint
  from (select id from core.prompt_catalogue where intent = 'dating' order by id limit 2) x;
insert into trip.sessions (account_id, airport_id, terminal_id, zone_id, side, pax_area, live_intents, verified_at, free_until, hard_expires_at)
select id, 'a0000000-0000-0000-0000-0000000000dd', 'b0000000-0000-0000-0000-0000000000dd', 'c0000000-0000-0000-0000-0000000000d1',
       'airside', 'domestic', '{dating}', now(), now() + interval '2 hours', now() + interval '3 hours'
  from core.accounts where id in ('a1111111-0000-4000-8000-0000000000d1','b2222222-0000-4000-8000-0000000000d2');
insert into social.matches (id, account_lo, account_hi, intent, airport_id) values
 ('e0000000-0000-4000-8000-0000000000d9','a1111111-0000-4000-8000-0000000000d1','b2222222-0000-4000-8000-0000000000d2','dating','a0000000-0000-0000-0000-0000000000dd');

set local role authenticated;
set local request.jwt.claims = '{"sub":"a1111111-0000-4000-8000-0000000000d1","role":"authenticated"}';
set local request.jwt.claim.sub = 'a1111111-0000-4000-8000-0000000000d1';

-- ---- house rules reminder
do $$ begin
  if not (api.me()->>'rules_due')::boolean then raise exception 'FAIL: 91-day-old reminder not due'; end if;
  perform api.ack_rules_reminder();
  if (api.me()->>'rules_due')::boolean then raise exception 'FAIL: reminder still due after Got it'; end if;
  raise notice 'ok: house rules reminder due after 90 days, cleared by Got it';
end $$;
set local request.jwt.claims = '{"sub":"b2222222-0000-4000-8000-0000000000d2","role":"authenticated"}';
set local request.jwt.claim.sub = 'b2222222-0000-4000-8000-0000000000d2';
do $$ begin
  if (api.me()->>'rules_due')::boolean then raise exception 'FAIL: 10-day-old reminder due'; end if;
  raise notice 'ok: a recent reminder is not due';
end $$;

-- ---- mode switch
set local request.jwt.claims = '{"sub":"a1111111-0000-4000-8000-0000000000d1","role":"authenticated"}';
set local request.jwt.claim.sub = 'a1111111-0000-4000-8000-0000000000d1';
do $$ begin
  begin perform api.set_live_intents('{dating,networking}'); raise exception 'FAIL: incomplete profile went live';
  exception when others then if sqlerrm <> 'profile_incomplete' then raise; end if; end;
  begin perform api.set_live_intents('{}'); raise exception 'FAIL: no mode accepted';
  exception when others then if sqlerrm <> 'no_intent' then raise; end if; end;
  raise notice 'ok: only complete profiles go live, and at least one mode';
end $$;
reset role;
insert into core.profile_media (id, profile_id, storage_key, position, state) values
 ('e0000000-0000-4000-8000-0000000000da','a1111111-0000-4000-8000-00000000d0a2','a1111111-0000-4000-8000-0000000000d1/n0.jpg',0,'pending_review');
set local role authenticated;
do $$ begin
  if api.set_live_intents('{networking,dating,dating}') <> '{dating,networking}' then raise exception 'FAIL: both modes'; end if;
  if (select live_intents from api.my_session()) <> '{dating,networking}' then raise exception 'FAIL: trip not live in both'; end if;
  perform api.set_live_intents('{networking}');
  if (select live_intents from api.my_session()) <> '{networking}' then raise exception 'FAIL: dating not paused'; end if;
  raise notice 'ok: go live in both, pause one';
end $$;
reset role;
update core.profiles set is_visible = false where id = 'a1111111-0000-4000-8000-00000000d0a1';
set local role authenticated;
do $$ begin
  begin perform api.set_live_intents('{dating}'); raise exception 'FAIL: hidden profile went live';
  exception when others then if sqlerrm <> 'profile_incomplete' then raise; end if; end;
  raise notice 'ok: a profile turned off in Settings cannot go live';
end $$;
reset role;
update core.profiles set is_visible = true where id = 'a1111111-0000-4000-8000-00000000d0a1';
update core.accounts set safety_hold_at = now() where id = 'a1111111-0000-4000-8000-0000000000d1';
set local role authenticated;
do $$ begin
  begin perform api.set_live_intents('{dating}'); raise exception 'FAIL: mode changed during a hold';
  exception when others then if sqlerrm <> 'on_hold' then raise; end if; end;
  raise notice 'ok: no mode change during a safety hold';
end $$;
reset role;
update core.accounts set safety_hold_at = null where id = 'a1111111-0000-4000-8000-0000000000d1';
set local role authenticated;

-- ---- next opening
do $$ declare j jsonb; begin
  j := api.next_opening('e0000000-0000-4000-8000-0000000000d9');
  if (j->>'open_now')::boolean then raise exception 'FAIL: closed café shown as open'; end if;
  if abs(extract(epoch from ((j->>'opens_at')::timestamptz - (now() + interval '2 hours')))) > 60 then
    raise exception 'FAIL: opens_at % is not in two hours', j->>'opens_at'; end if;
  if j->>'tz' <> 'Asia/Kolkata' then raise exception 'FAIL: time zone'; end if;
  raise notice 'ok: an empty meetup sheet learns when the next place opens';
end $$;
set local request.jwt.claims = '{"sub":"b2222222-0000-4000-8000-0000000000d3","role":"authenticated"}';
set local request.jwt.claim.sub = 'b2222222-0000-4000-8000-0000000000d3';
do $$ begin
  perform api.next_opening('e0000000-0000-4000-8000-0000000000d9');
  raise exception 'FAIL: a stranger read a match''s opening';
exception when others then if sqlerrm like 'FAIL%' then raise; end if;
  raise notice 'ok: only the match''s people can ask';
end $$;

rollback;
