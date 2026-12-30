-- Chat and likes inbox (migration 0007): inbox notes, match, send/replay/order, unread and read cursor,
-- header, membership, Realtime topics, matched photos, trip end closes the chat, block, expiry.
\set ON_ERROR_STOP 1
set search_path = public, extensions;
begin;

insert into geo.airports (id, iata, name, city, country_code, tz, geofence, is_live, source, is_test) values
 ('a0000000-0000-0000-0000-0000000000dd','ZZC','Test','Test','IN','Asia/Kolkata',
  st_multi(st_makeenvelope(40.0,40.0,40.1,40.1,4326))::geography, true, 'test', true);
insert into geo.terminals (id, airport_id, code, name, geofence, source) values
 ('b0000000-0000-0000-0000-0000000000dd','a0000000-0000-0000-0000-0000000000dd','T1','Test terminal',
  st_multi(st_makeenvelope(40.04,40.04,40.06,40.06,4326))::geography, 'test');
insert into geo.zones (id, terminal_id, side, pax_area, code, label) values
 ('c0000000-0000-0000-0000-0000000000d1','b0000000-0000-0000-0000-0000000000dd','airside','domestic','B','Pier B');

-- Dee: woman, dating + networking.  Eli: man, dating.  Fay: networking.
insert into auth.users (id, aud, role, email) values
 ('d1111111-0000-4000-8000-000000000001','authenticated','authenticated','dee@example.test'),
 ('e2222222-0000-4000-8000-000000000002','authenticated','authenticated','eli@example.test'),
 ('f3333333-0000-4000-8000-000000000003','authenticated','authenticated','fay@example.test');
insert into core.accounts (id, state, first_name, birth_date) values
 ('d1111111-0000-4000-8000-000000000001','active','Dee','1996-01-01'),
 ('e2222222-0000-4000-8000-000000000002','active','Eli','1995-01-01'),
 ('f3333333-0000-4000-8000-000000000003','active','Fay','1990-01-01');
insert into core.profiles (id, account_id, intent, first_name, gender, show_me) values
 ('d1111111-0000-4000-8000-0000000000d1','d1111111-0000-4000-8000-000000000001','dating','Dee','woman','{man}'),
 ('d1111111-0000-4000-8000-0000000000d2','d1111111-0000-4000-8000-000000000001','networking','Dee',null,null),
 ('e2222222-0000-4000-8000-0000000000e1','e2222222-0000-4000-8000-000000000002','dating','Eli','man','{woman}'),
 ('f3333333-0000-4000-8000-0000000000f2','f3333333-0000-4000-8000-000000000003','networking','Fay',null,null);
insert into core.profile_media (id, profile_id, storage_key, position, state) values
 ('e0000000-0000-4000-8000-0000000000e1','e2222222-0000-4000-8000-0000000000e1','e2222222-0000-4000-8000-000000000002/p0.jpg',0,'pending_review');
insert into core.profile_prompts (id, profile_id, prompt_id, answer, position)
select 'f0000000-0000-4000-8000-0000000000d1', 'd1111111-0000-4000-8000-0000000000d1', min(id), 'Filter coffee and a window seat', 0 from core.prompt_catalogue;
insert into trip.sessions (account_id, airport_id, terminal_id, zone_id, side, pax_area, live_intents, verified_at, free_until, hard_expires_at)
select a.id, 'a0000000-0000-0000-0000-0000000000dd', 'b0000000-0000-0000-0000-0000000000dd', 'c0000000-0000-0000-0000-0000000000d1',
       'airside', 'domestic', i.intents::core.intent[], now(), now() + interval '2 hours', now() + interval '3 hours'
  from core.accounts a join (values ('d1111111-0000-4000-8000-000000000001'::uuid, '{dating,networking}'),
                                    ('e2222222-0000-4000-8000-000000000002', '{dating}'),
                                    ('f3333333-0000-4000-8000-000000000003', '{networking}')) i(id, intents) on i.id = a.id;

create temp table kv (k text primary key, v text);
grant all on kv to authenticated;
set local role authenticated;

-- ---- Eli likes Dee's prompt with a note; Fay asks Dee to connect
set local request.jwt.claims = '{"sub":"e2222222-0000-4000-8000-000000000002","role":"authenticated"}';
set local request.jwt.claim.sub = 'e2222222-0000-4000-8000-000000000002';
do $$ begin perform api.send_like('d1111111-0000-4000-8000-0000000000d1', 'prompt', 'f0000000-0000-4000-8000-0000000000d1', 1, 'Window or aisle?', null, gen_random_uuid()); end $$;
do $$ declare r record; begin
  select * into r from api.likes_sent('dating');
  if r.first_name <> 'Dee' or r.note <> 'Window or aisle?' then raise exception 'FAIL: sent %', r; end if;
  raise notice 'ok: you see your own sent likes with your note';
end $$;
set local request.jwt.claims = '{"sub":"f3333333-0000-4000-8000-000000000003","role":"authenticated"}';
set local request.jwt.claim.sub = 'f3333333-0000-4000-8000-000000000003';
do $$ begin perform api.send_like('d1111111-0000-4000-8000-0000000000d2', 'profile', null, null, 'Twenty minutes to swap notes?', 'advice', gen_random_uuid()); end $$;

set local request.jwt.claims = '{"sub":"d1111111-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.jwt.claim.sub = 'd1111111-0000-4000-8000-000000000001';
do $$ declare r record; n int; b jsonb; begin
  select count(*) into n from api.likes_inbox('dating');
  if n <> 1 then raise exception 'FAIL: dating inbox has %', n; end if;
  select * into r from api.likes_inbox('dating');
  if r.first_name <> 'Eli' or r.note is not null then raise exception 'FAIL: dating note shown before a match: %', r.note; end if;
  if r.item->>'kind' <> 'prompt' or r.item->>'answer' <> 'Filter coffee and a window seat' then raise exception 'FAIL: item %', r.item; end if;
  if r.photo is null or r.zone_code <> 'B' then raise exception 'FAIL: photo or zone'; end if;
  select * into r from api.likes_inbox('networking');
  if r.note <> 'Twenty minutes to swap notes?' or r.purpose <> 'advice' then raise exception 'FAIL: networking note hidden'; end if;
  b := api.badges();
  if (b->>'likes')::int <> 2 or (b->>'unread')::int <> 0 then raise exception 'FAIL: badges %', b; end if;
  reset role;
  update social.likes set target_item_id = gen_random_uuid() where note = 'Window or aisle?';
  set local role authenticated;
  if (select item->>'kind' from api.likes_inbox('dating')) <> 'profile' then raise exception 'FAIL: removed item not shown as profile'; end if;
  reset role;
  update social.likes set target_item_id = 'f0000000-0000-4000-8000-0000000000d1' where note = 'Window or aisle?';
  set local role authenticated;
  raise notice 'ok: inbox hides dating notes until a match, shows networking notes; removed items read as the profile';
end $$;

-- ---- Dee likes Eli back: a chat appears for both
do $$ declare r record; begin
  select * into r from api.send_like('e2222222-0000-4000-8000-0000000000e1', 'profile', null, null, 'Coffee first?', null, gen_random_uuid());
  if r.match_id is null then raise exception 'FAIL: no match'; end if;
  insert into kv values ('match', r.match_id);
  select * into r from api.chats();
  if r.first_name <> 'Eli' or not r.open or not r.this_trip or r.unread <> 0 or r.last_body is not null then raise exception 'FAIL: chat row %', r; end if;
  if (select count(*) from api.likes_inbox('dating')) <> 0 then raise exception 'FAIL: matched like still in the inbox'; end if;
  raise notice 'ok: liking back opens a chat and empties the like';
end $$;

-- ---- Eli writes twice; a retried send keeps one copy
set local request.jwt.claims = '{"sub":"e2222222-0000-4000-8000-000000000002","role":"authenticated"}';
set local request.jwt.claim.sub = 'e2222222-0000-4000-8000-000000000002';
do $$ declare m uuid := (select v::uuid from kv where k = 'match'); cid uuid := gen_random_uuid(); a bigint; b bigint; c bigint; t record; begin
  a := (api.send_message(m, cid, 'text', '  Filter coffee: how strong?  ')).seq;
  b := (api.send_message(m, cid, 'text', 'Filter coffee: how strong?')).seq;
  c := (api.send_message(m, gen_random_uuid(), 'text', 'I''m by the bookshop')).seq;
  if a <> 1 or b <> 1 or c <> 2 then raise exception 'FAIL: seq % % %', a, b, c; end if;
  select * into t from api.thread(m) order by seq limit 1;
  if not t.mine or t.client_id <> cid or t.body <> 'Filter coffee: how strong?' then raise exception 'FAIL: own message %', t; end if;
  begin perform api.send_message(m, gen_random_uuid(), 'text', '   ');
    raise exception 'FAIL: empty message sent';
  exception when others then if sqlerrm <> 'empty_message' then raise; end if; end;
  raise notice 'ok: messages are trimmed, ordered by seq, and a retried send keeps one copy';
end $$;

-- ---- Dee reads: unread, read cursor only moves forward
set local request.jwt.claims = '{"sub":"d1111111-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.jwt.claim.sub = 'd1111111-0000-4000-8000-000000000001';
do $$ declare m uuid := (select v::uuid from kv where k = 'match'); n int; t record; h jsonb; begin
  select unread into n from api.chats();
  if n <> 2 or (api.badges()->>'unread')::int <> 2 then raise exception 'FAIL: unread %', n; end if;
  select count(*) into n from api.thread(m) x where not x.mine and x.client_id is null;
  if n <> 2 then raise exception 'FAIL: thread for the reader'; end if;
  select count(*) into n from api.thread(m, 1);
  if n <> 1 then raise exception 'FAIL: since seq 1 gave %', n; end if;
  perform api.mark_read(m, 1);
  select unread into n from api.chats(); if n <> 1 then raise exception 'FAIL: unread after read 1 = %', n; end if;
  perform api.mark_read(m, 0);
  select unread into n from api.chats(); if n <> 1 then raise exception 'FAIL: read cursor moved back'; end if;
  perform api.mark_read(m, 99);
  select unread into n from api.chats(); if n <> 0 then raise exception 'FAIL: unread after read all = %', n; end if;
  h := api.chat_header(m);
  if h->>'first_name' <> 'Eli' or not (h->>'open')::boolean or h->>'zone_code' <> 'B' or (h->>'together_min')::int < 100 then raise exception 'FAIL: header %', h; end if;
  if jsonb_array_length(h->'likes') <> 2 or h->'likes'->1->>'note' <> 'Window or aisle?' or not (h->'likes'->0->>'mine')::boolean then raise exception 'FAIL: header likes %', h->'likes'; end if;
  if h::text like '%e2222222-0000-4000-8000-000000000002"%' then raise exception 'FAIL: header leaks the account id'; end if;
  if (h->>'my_read_seq')::int <> 2 or (h->>'their_read_seq')::int <> 2 then raise exception 'FAIL: read seqs %', h; end if;
  if h->>'side' not in ('lo', 'hi') then raise exception 'FAIL: side %', h->>'side'; end if;
  raise notice 'ok: unread counts follow the read cursor, which only moves forward; header shows both likes';
end $$;

-- ---- Fay is not in the chat
set local request.jwt.claims = '{"sub":"f3333333-0000-4000-8000-000000000003","role":"authenticated"}';
set local request.jwt.claim.sub = 'f3333333-0000-4000-8000-000000000003';
do $$ declare m uuid := (select v::uuid from kv where k = 'match'); begin
  if social.may_join('match:' || m) then raise exception 'FAIL: Fay may join the match topic'; end if;
  if social.may_join('user:d1111111-0000-4000-8000-000000000001') then raise exception 'FAIL: Fay may join Dee''s topic'; end if;
  if not social.may_join('user:f3333333-0000-4000-8000-000000000003') then raise exception 'FAIL: Fay can''t join her own topic'; end if;
  if social.may_join('match:not-a-uuid') then raise exception 'FAIL: odd topic accepted'; end if;
  begin perform api.thread(m); raise exception 'FAIL: Fay read the chat';
  exception when others then if sqlerrm <> 'not_a_member' then raise; end if; end;
  begin perform api.send_message(m, gen_random_uuid(), 'text', 'hi'); raise exception 'FAIL: Fay wrote to the chat';
  exception when others then if sqlerrm <> 'not_a_member' then raise; end if; end;
  begin perform api.chat_header(m); raise exception 'FAIL: Fay read the header';
  exception when others then if sqlerrm <> 'not_a_member' then raise; end if; end;
  if exists (select 1 from api.chats()) then raise exception 'FAIL: Fay lists a chat'; end if;
  raise notice 'ok: only the two members can read, write or listen to a chat';
end $$;
do $$ begin
  perform social.likes_list('f3333333-0000-4000-8000-000000000003', 'networking', false);
  raise exception 'FAIL: client ran likes_list';
exception when insufficient_privilege then null;
end $$;
do $$ begin
  perform social.nudge('match:x', 'msg', '{}');
  raise exception 'FAIL: client ran nudge';
exception when insufficient_privilege then raise notice 'ok: chat helpers are closed to clients';
end $$;

-- ---- Eli hides: Dee still sees her match's photo and profile; then Eli's trip ends and the chat locks
set local request.jwt.claims = '{"sub":"e2222222-0000-4000-8000-000000000002","role":"authenticated"}';
set local request.jwt.claim.sub = 'e2222222-0000-4000-8000-000000000002';
select api.set_hidden(true);
set local request.jwt.claims = '{"sub":"d1111111-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.jwt.claim.sub = 'd1111111-0000-4000-8000-000000000001';
do $$ declare m uuid := (select v::uuid from kv where k = 'match'); begin
  if not social.can_view_photo('e2222222-0000-4000-8000-000000000002/p0.jpg') then raise exception 'FAIL: matched photo hidden'; end if;
  if api.profile_card('e2222222-0000-4000-8000-0000000000e1')->>'first_name' <> 'Eli' then raise exception 'FAIL: matched profile'; end if;
  if not (api.profile_card('e2222222-0000-4000-8000-0000000000e1')->>'matched')::boolean then raise exception 'FAIL: profile not marked matched'; end if;
  perform api.send_message(m, gen_random_uuid(), 'text', 'Still here?');
  raise notice 'ok: a match stays visible and chattable while hidden from the deck';
end $$;
set local request.jwt.claims = '{"sub":"e2222222-0000-4000-8000-000000000002","role":"authenticated"}';
set local request.jwt.claim.sub = 'e2222222-0000-4000-8000-000000000002';
select api.end_session();
set local request.jwt.claims = '{"sub":"d1111111-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.jwt.claim.sub = 'd1111111-0000-4000-8000-000000000001';
do $$ declare m uuid := (select v::uuid from kv where k = 'match'); r record; begin
  select * into r from api.chats();
  if r.open or r.free_label is not null then raise exception 'FAIL: chat still open after the trip ended %', r; end if;
  if (api.chat_header(m)->>'open')::boolean then raise exception 'FAIL: header open'; end if;
  if (select count(*) from api.thread(m)) <> 3 then raise exception 'FAIL: history gone'; end if;
  begin perform api.send_message(m, gen_random_uuid(), 'text', 'Hello?'); raise exception 'FAIL: wrote to a closed chat';
  exception when others then if sqlerrm <> 'chat_closed' then raise; end if; end;
  raise notice 'ok: a chat locks when either trip ends, and its history stays readable';
end $$;

-- ---- the same two match again on a later trip: the chat counts as this trip again
reset role;
update trip.sessions set created_at = now() - interval '2 hours' where account_id = 'd1111111-0000-4000-8000-000000000001';
update social.matches set created_at = now() - interval '1 day', opened_at = now() - interval '1 day' where id = (select v::uuid from kv where k = 'match');
set local role authenticated;
do $$ begin
  if (select this_trip from api.chats()) then raise exception 'FAIL: an old match counts as this trip'; end if;
end $$;
reset role;
update social.matches set state = 'unmatched', ended_at = now() where id = (select v::uuid from kv where k = 'match');
update social.matches set state = 'active', ended_at = null where id = (select v::uuid from kv where k = 'match');
set local role authenticated;
do $$ begin
  if not (select this_trip from api.chats()) then raise exception 'FAIL: a re-opened match is not this trip'; end if;
  raise notice 'ok: a match opened again on a later trip counts as this trip';
end $$;

-- ---- Dee blocks Eli: the chat leaves the list and can't be read
do $$ declare m uuid := (select v::uuid from kv where k = 'match'); begin
  perform api.block('e2222222-0000-4000-8000-0000000000e1');
  if exists (select 1 from api.chats()) then raise exception 'FAIL: blocked chat listed'; end if;
  if social.can_view_photo('e2222222-0000-4000-8000-000000000002/p0.jpg') then raise exception 'FAIL: blocked photo visible'; end if;
  if social.may_join('match:' || m) then raise exception 'FAIL: blocked topic joinable'; end if;
  begin perform api.thread(m); raise exception 'FAIL: blocked chat readable';
  exception when others then if sqlerrm <> 'chat_closed' then raise; end if; end;
  raise notice 'ok: block removes the chat, its photos and its topic';
end $$;

-- ---- an expired like leaves the inbox, and the same person can like again later
reset role;
update social.likes set expires_at = now() - interval '1 minute', state = 'expired' where note = 'Twenty minutes to swap notes?';
-- as if Fay's first like came from an earlier trip that has since ended
with old as (
  insert into trip.sessions (account_id, airport_id, terminal_id, zone_id, side, pax_area, live_intents,
                             verified_at, free_until, hard_expires_at, state, ended_at)
  values ('f3333333-0000-4000-8000-000000000003', 'a0000000-0000-0000-0000-0000000000dd', 'b0000000-0000-0000-0000-0000000000dd',
          'c0000000-0000-0000-0000-0000000000d1', 'airside', 'domestic', '{networking}',
          now() - interval '5 hours', now() - interval '3 hours', now() - interval '2 hours', 'ended', now() - interval '2 hours')
  returning id)
update social.likes set from_session = (select id from old) where note = 'Twenty minutes to swap notes?';
set local role authenticated;
do $$ begin
  if exists (select 1 from api.likes_inbox('networking')) then raise exception 'FAIL: expired like listed'; end if;
  raise notice 'ok: expired likes leave the inbox';
end $$;
set local request.jwt.claims = '{"sub":"f3333333-0000-4000-8000-000000000003","role":"authenticated"}';
set local request.jwt.claim.sub = 'f3333333-0000-4000-8000-000000000003';
do $$ begin
  perform api.send_like('d1111111-0000-4000-8000-0000000000d2', 'profile', null, null, 'Second try?', 'chat', gen_random_uuid());
end $$;
reset role;
-- the expiry job ends likes from trips that ended; it must leave the new like (from today's trip) alone
select trip.expire_sessions();
set local role authenticated;
set local request.jwt.claims = '{"sub":"d1111111-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.jwt.claim.sub = 'd1111111-0000-4000-8000-000000000001';
do $$ declare r record; begin
  select * into r from api.likes_inbox('networking');
  if r.note <> 'Second try?' or r.purpose <> 'chat' then raise exception 'FAIL: second like %', r; end if;
  raise notice 'ok: liking the same person again after a like expired works, and stays live';
end $$;

rollback;
