-- Discovery rules (migration 0006): deck, profile view, photo access, likes to a match, block, hide, reverify.
\set ON_ERROR_STOP 1
set search_path = public, extensions;
begin;

insert into geo.airports (id, iata, name, city, country_code, tz, geofence, is_live, source, is_test) values
 ('a0000000-0000-0000-0000-0000000000cc','ZZS','Test','Test','IN','Asia/Kolkata',
  st_multi(st_makeenvelope(30.0,30.0,30.1,30.1,4326))::geography, true, 'test', true);
insert into geo.terminals (id, airport_id, code, name, geofence, source) values
 ('b0000000-0000-0000-0000-0000000000cc','a0000000-0000-0000-0000-0000000000cc','T1','Test terminal',
  st_multi(st_makeenvelope(30.04,30.04,30.06,30.06,4326))::geography, 'test');
insert into geo.zones (id, terminal_id, side, pax_area, code, label) values
 ('c0000000-0000-0000-0000-0000000000c1','b0000000-0000-0000-0000-0000000000cc','airside','domestic','A','Pier A');

-- A: woman, wants men.  B and C: men, want women.
insert into auth.users (id, aud, role, email) values
 ('a1111111-0000-4000-8000-000000000001','authenticated','authenticated','a@example.test'),
 ('b2222222-0000-4000-8000-000000000002','authenticated','authenticated','b@example.test'),
 ('c3333333-0000-4000-8000-000000000003','authenticated','authenticated','c@example.test');
insert into core.accounts (id, state, first_name, birth_date) values
 ('a1111111-0000-4000-8000-000000000001','active','Ana','1996-01-01'),
 ('b2222222-0000-4000-8000-000000000002','active','Ben','1995-01-01'),
 ('c3333333-0000-4000-8000-000000000003','active','Cal','1994-01-01');
insert into core.profiles (id, account_id, intent, first_name, gender, show_me) values
 ('a1111111-0000-4000-8000-0000000000a1','a1111111-0000-4000-8000-000000000001','dating','Ana','woman','{man}'),
 ('b2222222-0000-4000-8000-0000000000b1','b2222222-0000-4000-8000-000000000002','dating','Ben','man','{woman}'),
 ('c3333333-0000-4000-8000-0000000000c1','c3333333-0000-4000-8000-000000000003','dating','Cal','man','{woman}');
insert into core.profile_media (id, profile_id, storage_key, position, state) values
 ('e0000000-0000-4000-8000-0000000000b1','b2222222-0000-4000-8000-0000000000b1','b2222222-0000-4000-8000-000000000002/p0.jpg',0,'pending_review'),
 ('e0000000-0000-4000-8000-0000000000b2','b2222222-0000-4000-8000-0000000000b1','b2222222-0000-4000-8000-000000000002/p1.jpg',1,'rejected');
insert into core.profile_prompts (id, profile_id, prompt_id, answer, position)
select 'f0000000-0000-4000-8000-0000000000b1', 'b2222222-0000-4000-8000-0000000000b1', min(id), 'Chai at the window', 0 from core.prompt_catalogue;
insert into trip.sessions (account_id, airport_id, terminal_id, zone_id, side, pax_area, live_intents, verified_at, free_until, hard_expires_at)
select id, 'a0000000-0000-0000-0000-0000000000cc', 'b0000000-0000-0000-0000-0000000000cc', 'c0000000-0000-0000-0000-0000000000c1',
       'airside', 'domestic', '{dating}', now(), now() + interval '2 hours', now() + interval '3 hours'
  from core.accounts where id in ('a1111111-0000-4000-8000-000000000001','b2222222-0000-4000-8000-000000000002','c3333333-0000-4000-8000-000000000003');

set local role authenticated;
set local request.jwt.claims = '{"sub":"a1111111-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.jwt.claim.sub = 'a1111111-0000-4000-8000-000000000001';

do $$ declare r record; n int; begin
  select count(*) into n from api.discover('dating');
  if n <> 2 then raise exception 'FAIL: deck has % people', n; end if;
  select * into r from api.discover('dating') where first_name = 'Ben';
  if r.main_photo <> 'b2222222-0000-4000-8000-000000000002/p0.jpg' or r.photo_count <> 1 then raise exception 'FAIL: photo % %', r.main_photo, r.photo_count; end if;
  if r.prompt_answer <> 'Chai at the window' or r.prompt_label is null then raise exception 'FAIL: prompt'; end if;
  if r.zone_code <> 'A' or r.free_label is null then raise exception 'FAIL: zone or time'; end if;
  raise notice 'ok: deck lists both men with photo, prompt, zone and rough time';
end $$;

do $$ declare c jsonb; begin
  c := api.profile_card('b2222222-0000-4000-8000-0000000000b1');
  if c->>'first_name' <> 'Ben' or jsonb_array_length(c->'photos') <> 1 or jsonb_array_length(c->'prompts') <> 1 then raise exception 'FAIL: card %', c; end if;
  if c ? 'account_id' or c::text like '%b2222222-0000-4000-8000-000000000002"%' then raise exception 'FAIL: card leaks the account id'; end if;
  if not social.can_view_photo('b2222222-0000-4000-8000-000000000002/p0.jpg') then raise exception 'FAIL: photo not readable'; end if;
  if social.can_view_photo('b2222222-0000-4000-8000-000000000002/p1.jpg') then raise exception 'FAIL: rejected photo readable'; end if;
  raise notice 'ok: profile view and photo access, rejected photos hidden';
end $$;

do $$ begin
  perform social.can_view_profile('a1111111-0000-4000-8000-000000000001', 'b2222222-0000-4000-8000-0000000000b1');
  raise exception 'FAIL: client ran can_view_profile';
exception when insufficient_privilege then raise notice 'ok: the visibility rule itself is closed to clients';
end $$;

-- ---- Cal (wants women) cannot see Ben (a man)
set local request.jwt.claims = '{"sub":"c3333333-0000-4000-8000-000000000003","role":"authenticated"}';
set local request.jwt.claim.sub = 'c3333333-0000-4000-8000-000000000003';
do $$ begin
  if social.can_view_photo('b2222222-0000-4000-8000-000000000002/p0.jpg') then raise exception 'FAIL: Cal sees Ben''s photo'; end if;
  perform api.profile_card('b2222222-0000-4000-8000-0000000000b1');
  raise exception 'FAIL: Cal opened Ben''s profile';
exception when others then if sqlerrm <> 'not_available' then raise; end if; raise notice 'ok: preferences apply to profile view and photos';
end $$;

-- ---- like both ways makes a match
set local request.jwt.claims = '{"sub":"a1111111-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.jwt.claim.sub = 'a1111111-0000-4000-8000-000000000001';
do $$ declare r record; begin
  select * into r from api.send_like('b2222222-0000-4000-8000-0000000000b1', 'prompt', 'f0000000-0000-4000-8000-0000000000b1', 1, 'Which window?', null, gen_random_uuid());
  if r.match_id is not null then raise exception 'FAIL: match on first like'; end if;
  raise notice 'ok: a like on its own is not a match';
end $$;

set local request.jwt.claims = '{"sub":"b2222222-0000-4000-8000-000000000002","role":"authenticated"}';
set local request.jwt.claim.sub = 'b2222222-0000-4000-8000-000000000002';
do $$ declare r record; begin
  select * into r from api.send_like('a1111111-0000-4000-8000-0000000000a1', 'profile', null, null, null, null, gen_random_uuid());
  if r.match_id is null then raise exception 'FAIL: no match on like back'; end if;
  raise notice 'ok: liking back makes a match';
end $$;

set local request.jwt.claims = '{"sub":"a1111111-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.jwt.claim.sub = 'a1111111-0000-4000-8000-000000000001';
do $$ begin
  if exists (select 1 from api.discover('dating') where first_name = 'Ben') then raise exception 'FAIL: match still in deck'; end if;
  raise notice 'ok: matched people leave the deck';
end $$;

-- ---- a hidden traveller disappears; a pass removes someone for this trip
reset role;
update trip.sessions set state = 'hidden', hidden_at = now() where account_id = 'c3333333-0000-4000-8000-000000000003';
set local role authenticated;
do $$ begin
  if exists (select 1 from api.discover('dating') where first_name = 'Cal') then raise exception 'FAIL: hidden person in deck'; end if;
  perform api.profile_card('c3333333-0000-4000-8000-0000000000c1');
  raise exception 'FAIL: hidden profile opened';
exception when others then if sqlerrm <> 'not_available' then raise; end if; raise notice 'ok: hidden travellers leave the deck and their profile closes';
end $$;
reset role;
update trip.sessions set state = 'active', hidden_at = null where account_id = 'c3333333-0000-4000-8000-000000000003';
set local role authenticated;

do $$ begin
  perform api.pass('c3333333-0000-4000-8000-0000000000c1');
  if exists (select 1 from api.discover('dating') where first_name = 'Cal') then raise exception 'FAIL: passed person in deck'; end if;
  raise notice 'ok: a pass removes someone for the rest of the trip';
end $$;

-- ---- block works both ways
do $$ begin
  perform api.block('c3333333-0000-4000-8000-0000000000c1');
end $$;
set local request.jwt.claims = '{"sub":"c3333333-0000-4000-8000-000000000003","role":"authenticated"}';
set local request.jwt.claim.sub = 'c3333333-0000-4000-8000-000000000003';
do $$ begin
  if exists (select 1 from api.discover('dating') where first_name = 'Ana') then raise exception 'FAIL: blocker shown to blocked'; end if;
  perform api.profile_card('a1111111-0000-4000-8000-0000000000a1');
  raise exception 'FAIL: blocked person opened the blocker''s profile';
exception when others then if sqlerrm <> 'not_available' then raise; end if; raise notice 'ok: block hides both people from each other';
end $$;

-- ---- photos waiting for review show only at test airports
reset role;
update geo.airports set is_test = false where id = 'a0000000-0000-0000-0000-0000000000cc';
set local role authenticated;
set local request.jwt.claims = '{"sub":"b2222222-0000-4000-8000-000000000002","role":"authenticated"}';
set local request.jwt.claim.sub = 'b2222222-0000-4000-8000-000000000002';
reset role;
delete from social.matches; delete from social.swipes;   -- so Ana is back in Ben's deck
set local role authenticated;
do $$ declare r record; begin
  select * into r from api.discover('dating') where first_name = 'Ana';
  if r.profile_id is null then raise exception 'FAIL: Ana missing'; end if;
  if r.main_photo is not null then raise exception 'FAIL: unreviewed photo shown'; end if;
  raise notice 'ok: at a real airport only approved photos show';
end $$;

-- ---- reverify keeps the trip fresh only inside the terminal
do $$ begin
  if not api.reverify(30.05, 30.05, 20) then raise exception 'FAIL: inside refused'; end if;
  if api.reverify(31.0, 31.0, 20) then raise exception 'FAIL: outside accepted'; end if;
  raise notice 'ok: reverify inside the terminal only';
end $$;

rollback;
