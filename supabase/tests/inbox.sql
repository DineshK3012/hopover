-- Notifications inbox (migration 0017).
\set ON_ERROR_STOP 1
set search_path = public, extensions;
begin;

insert into geo.airports (id, iata, name, city, country_code, tz, geofence, is_live, source, is_test) values
 ('a0000000-0000-0000-0000-0000000000cc','ZZS','Test','Test','IN','Asia/Kolkata',
  st_multi(st_makeenvelope(36.0,36.0,36.1,36.1,4326))::geography, true, 'test', true);
insert into geo.terminals (id, airport_id, code, name, geofence, source) values
 ('b0000000-0000-0000-0000-0000000000cc','a0000000-0000-0000-0000-0000000000cc','T1','Test terminal',
  st_multi(st_makeenvelope(36.04,36.04,36.06,36.06,4326))::geography, 'test');
insert into geo.zones (id, terminal_id, side, pax_area, code, label) values
 ('c0000000-0000-0000-0000-0000000000c1','b0000000-0000-0000-0000-0000000000cc','airside','domestic','A','Pier A');
insert into geo.venues (id, zone_id, name, category, landmark, min_age, is_public) values
 ('d0000000-0000-0000-0000-0000000000c1','c0000000-0000-0000-0000-0000000000c1','Test Café','cafe','by gate A1',0,true);
alter table auth.users add column if not exists phone text;
insert into auth.users (id, aud, role) values
 ('a1111111-0000-4000-8000-0000000000c1','authenticated','authenticated'),
 ('b2222222-0000-4000-8000-0000000000c2','authenticated','authenticated'),
 ('c3333333-0000-4000-8000-0000000000c3','authenticated','authenticated');
insert into core.accounts (id, state, first_name, birth_date) values
 ('a1111111-0000-4000-8000-0000000000c1','active','Una','1995-01-01'),
 ('b2222222-0000-4000-8000-0000000000c2','active','Vik','1994-01-01'),
 ('c3333333-0000-4000-8000-0000000000c3','active','Zoe','1993-01-01');
insert into core.profiles (id, account_id, intent, first_name, gender, show_me) values
 ('a1111111-0000-4000-8000-00000000c0a1','a1111111-0000-4000-8000-0000000000c1','dating','Una','woman','{man}'),
 ('b2222222-0000-4000-8000-00000000c0b1','b2222222-0000-4000-8000-0000000000c2','dating','Vik','man','{woman}');
insert into trip.sessions (id, account_id, airport_id, terminal_id, zone_id, side, pax_area, live_intents, verified_at, free_until, hard_expires_at)
select ('e3000000-0000-4000-8000-0000000000c' || right(id::text, 1))::uuid, id, 'a0000000-0000-0000-0000-0000000000cc', 'b0000000-0000-0000-0000-0000000000cc',
       'c0000000-0000-0000-0000-0000000000c1', 'airside', 'domestic', '{dating}', now(),
       case when first_name = 'Una' then now() + interval '10 minutes' else now() + interval '2 hours' end, now() + interval '3 hours'
  from core.accounts where id in ('a1111111-0000-4000-8000-0000000000c1','b2222222-0000-4000-8000-0000000000c2');
insert into social.matches (id, account_lo, account_hi, intent, airport_id) values
 ('e0000000-0000-4000-8000-0000000000c1','a1111111-0000-4000-8000-0000000000c1','b2222222-0000-4000-8000-0000000000c2','dating','a0000000-0000-0000-0000-0000000000cc');
insert into social.match_reads (match_id, account_id) values
 ('e0000000-0000-4000-8000-0000000000c1','a1111111-0000-4000-8000-0000000000c1'),
 ('e0000000-0000-4000-8000-0000000000c1','b2222222-0000-4000-8000-0000000000c2');
-- Zoe turned like notifications off.
insert into core.settings (account_id, notify) values ('c3333333-0000-4000-8000-0000000000c3', '{"likes":false,"matches":true,"messages":true,"meetups":true,"time":true}');

-- Events, as the api functions write them.
insert into ops.outbox (topic, dedupe_key, payload) values
 ('push.like', 'like:t1', '{"to":"b2222222-0000-4000-8000-0000000000c2","intent":"dating"}'),
 ('push.like', 'like:t2', '{"to":"c3333333-0000-4000-8000-0000000000c3","intent":"dating"}'),
 ('push.match', 'match:t1', '{"match_id":"e0000000-0000-4000-8000-0000000000c1"}');
select null from social.post('e0000000-0000-4000-8000-0000000000c1', 'a1111111-0000-4000-8000-0000000000c1', gen_random_uuid(), 'text', 'Hi!', null);
select null from social.post('e0000000-0000-4000-8000-0000000000c1', 'a1111111-0000-4000-8000-0000000000c1', gen_random_uuid(), 'text', 'Coffee?', null);

do $$ begin
  if exists (select 1 from ops.notifications where account_id = 'c3333333-0000-4000-8000-0000000000c3') then
    raise exception 'FAIL: like item despite the setting being off'; end if;
  raise notice 'ok: a kind turned off in Settings makes no item';
end $$;

set local role authenticated;
set local request.jwt.claims = '{"sub":"b2222222-0000-4000-8000-0000000000c2","role":"authenticated"}';
set local request.jwt.claim.sub = 'b2222222-0000-4000-8000-0000000000c2';
do $$ declare r record; begin
  if (select count(*) from api.inbox()) <> 3 then raise exception 'FAIL: Vik has % items', (select count(*) from api.inbox()); end if;
  select * into r from api.inbox() where kind = 'match';
  if r.title <> 'You matched with Una' then raise exception 'FAIL: match title %', r.title; end if;
  select * into r from api.inbox() where kind = 'message';
  if r.title <> 'Una' or r.body <> '2 new messages' then raise exception 'FAIL: message item % / %', r.title, r.body; end if;
  if (api.badges()->>'inbox')::int <> 3 or (api.badges()->>'new_matches')::int <> 1 then raise exception 'FAIL: badges %', api.badges(); end if;
  perform api.inbox_read_chat('e0000000-0000-4000-8000-0000000000c1');
  if (api.badges()->>'new_matches')::int <> 0 or (api.badges()->>'inbox')::int <> 1 then raise exception 'FAIL: opening the chat left %', api.badges(); end if;
  reset role;
  update ops.notifications set read_at = null where account_id = 'b2222222-0000-4000-8000-0000000000c2';
  set local role authenticated;
  raise notice 'ok: like, match and one item per chat that counts its messages; opening the chat reads them';
end $$;

-- Reading the chat reads its item; the next message starts the count again.
reset role;
update social.match_reads set last_read_seq = 2 where match_id = 'e0000000-0000-4000-8000-0000000000c1' and account_id = 'b2222222-0000-4000-8000-0000000000c2';
set local role authenticated;
do $$ begin
  if not (select is_read from api.inbox() where kind = 'message') then raise exception 'FAIL: read chat still unread in the inbox'; end if;
  raise notice 'ok: reading the chat reads its inbox item';
end $$;
reset role;
select null from social.post('e0000000-0000-4000-8000-0000000000c1', 'a1111111-0000-4000-8000-0000000000c1', gen_random_uuid(), 'text', 'Still there?', null);
select null from social.post('e0000000-0000-4000-8000-0000000000c1', 'a1111111-0000-4000-8000-0000000000c1', gen_random_uuid(), 'meetup_card',
                   'suggested meeting at Test Café', '{"meetup_id":"e1000000-0000-4000-8000-0000000000c1","version":1,"event":"proposed"}');
set local role authenticated;
do $$ declare r record; begin
  select * into r from api.inbox() where kind = 'message';
  if r.is_read or r.body <> 'New message' then raise exception 'FAIL: after reading, the next message reads %', r.body; end if;
  if (select count(*) from api.inbox() where kind = 'message') <> 1 then raise exception 'FAIL: second chat item'; end if;
  select * into r from api.inbox() where kind = 'meetup';
  if r.title <> 'Una suggested meeting at Test Café' then raise exception 'FAIL: meetup title %', r.title; end if;
  if (select kind from api.inbox() limit 1) <> 'meetup' then raise exception 'FAIL: newest first'; end if;
  raise notice 'ok: a new message after reading starts at one; meetup cards are meetup items, newest first';
end $$;

-- Marking read: your own items only.
do $$ declare mine bigint; begin
  select id into mine from api.inbox() where kind = 'like';
  perform api.inbox_read(array[mine]);
  if not (select is_read from api.inbox() where id = mine) then raise exception 'FAIL: mark_read'; end if;
  perform api.inbox_read_all();
  if exists (select 1 from api.inbox() where not is_read) then raise exception 'FAIL: mark_all_read'; end if;
  if (api.badges()->>'inbox')::int <> 0 then raise exception 'FAIL: badge after all read'; end if;
  raise notice 'ok: mark one or all read; the badge follows';
end $$;
set local request.jwt.claims = '{"sub":"a1111111-0000-4000-8000-0000000000c1","role":"authenticated"}';
set local request.jwt.claim.sub = 'a1111111-0000-4000-8000-0000000000c1';
do $$ declare theirs bigint[]; begin
  perform api.inbox_read_all();
  reset role;
  select array_agg(id) into theirs from ops.notifications where account_id = 'b2222222-0000-4000-8000-0000000000c2';
  update ops.notifications set read_at = null where account_id = 'b2222222-0000-4000-8000-0000000000c2';
  set local role authenticated;
  perform api.inbox_read(theirs);
  if exists (select 1 from api.inbox() where id = any(theirs)) then raise exception 'FAIL: saw another person''s items'; end if;
  reset role;
  if exists (select 1 from ops.notifications where id = any(theirs) and read_at is not null) then raise exception 'FAIL: marked another person''s items'; end if;
  raise notice 'ok: other people''s items can''t be seen or marked';
end $$;

-- Timers: Una's free time ends in 10 minutes.
reset role;
do $$ begin
  perform ops.inbox_timers();
  perform ops.inbox_timers();
  if (select count(*) from ops.notifications where account_id = 'a1111111-0000-4000-8000-0000000000c1' and kind = 'time') <> 1 then
    raise exception 'FAIL: time item count'; end if;
  raise notice 'ok: one "time ends soon" item per trip';
end $$;
set local role authenticated;
do $$ begin
  if not exists (select 1 from api.inbox() where kind = 'time') then raise exception 'FAIL: time item hidden during the trip'; end if;
end $$;
reset role;
update trip.sessions set state = 'ended' where account_id = 'a1111111-0000-4000-8000-0000000000c1';
set local role authenticated;
do $$ begin
  if exists (select 1 from api.inbox() where kind = 'time') then raise exception 'FAIL: time item outlived the trip'; end if;
  raise notice 'ok: the time item goes with its trip';
end $$;

-- Blocking hides the chat's items; expired ones are deleted.
reset role;
update social.matches set state = 'blocked' where id = 'e0000000-0000-4000-8000-0000000000c1';
update ops.notifications set expires_at = now() - interval '1 minute' where account_id = 'b2222222-0000-4000-8000-0000000000c2' and kind = 'like';
set local request.jwt.claims = '{"sub":"b2222222-0000-4000-8000-0000000000c2","role":"authenticated"}';
set local request.jwt.claim.sub = 'b2222222-0000-4000-8000-0000000000c2';
set local role authenticated;
do $$ begin
  if exists (select 1 from api.inbox()) then raise exception 'FAIL: % items left', (select count(*) from api.inbox()); end if;
  raise notice 'ok: a blocked chat''s items and expired items leave the inbox';
end $$;
reset role;
do $$ begin
  perform ops.inbox_timers();
  if exists (select 1 from ops.notifications where expires_at < now()) then raise exception 'FAIL: expired items kept'; end if;
  raise notice 'ok: the timer job deletes expired items';
end $$;
set local role authenticated;
do $$ begin
  perform ops.inbox_timers();
  raise exception 'FAIL: client ran the timer job';
exception when insufficient_privilege then raise notice 'ok: inbox internals are closed to clients';
end $$;

rollback;
