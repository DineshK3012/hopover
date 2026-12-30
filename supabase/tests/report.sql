-- Report with evidence, merge, block in the same step, images_of_me, auto-hide and the hold,
-- my_reports without names, unmatch, blocked people and unblock (migration 0009).
\set ON_ERROR_STOP 1
set search_path = public, extensions;
begin;

insert into geo.airports (id, iata, name, city, country_code, tz, geofence, is_live, source, is_test) values
 ('a0000000-0000-0000-0000-0000000000ff','ZZR','Test','Test','IN','Asia/Kolkata',
  st_multi(st_makeenvelope(60.0,60.0,60.1,60.1,4326))::geography, true, 'test', true);
insert into geo.terminals (id, airport_id, code, name, geofence, source) values
 ('b0000000-0000-0000-0000-0000000000ff','a0000000-0000-0000-0000-0000000000ff','T1','Test terminal',
  st_multi(st_makeenvelope(60.04,60.04,60.06,60.06,4326))::geography, 'test');
insert into geo.zones (id, terminal_id, side, pax_area, code, label) values
 ('c0000000-0000-0000-0000-0000000000f1','b0000000-0000-0000-0000-0000000000ff','airside','domestic','A','Pier A');

-- Ann, Cat and Dan report; Bob and Eve are reported.
insert into auth.users (id, aud, role, email)
select ('a0f00000-0000-4000-8000-00000000000' || n)::uuid, 'authenticated', 'authenticated', 'r' || n || '@example.test' from generate_series(1, 5) n;
insert into core.accounts (id, state, first_name, birth_date)
select ('a0f00000-0000-4000-8000-00000000000' || n)::uuid, 'active', (array['Ann','Bob','Cat','Dan','Eve'])[n], now() - interval '28 years' from generate_series(1, 5) n;
insert into core.profiles (id, account_id, intent, first_name, gender, show_me, headline)
select ('b0f00000-0000-4000-8000-00000000000' || n)::uuid, ('a0f00000-0000-4000-8000-00000000000' || n)::uuid, 'dating',
       (array['Ann','Bob','Cat','Dan','Eve'])[n], 'woman', '{man}', 'Hello from ' || (array['Ann','Bob','Cat','Dan','Eve'])[n]
from generate_series(1, 5) n;
insert into core.profile_media (profile_id, storage_key, position, state) values
 ('b0f00000-0000-4000-8000-000000000002', 'bob/p0.jpg', 0, 'approved'),
 ('b0f00000-0000-4000-8000-000000000005', 'eve/p0.jpg', 0, 'approved');
insert into trip.sessions (account_id, airport_id, terminal_id, zone_id, side, pax_area, live_intents, verified_at, free_until, hard_expires_at)
select ('a0f00000-0000-4000-8000-00000000000' || n)::uuid, 'a0000000-0000-0000-0000-0000000000ff', 'b0000000-0000-0000-0000-0000000000ff',
       'c0000000-0000-0000-0000-0000000000f1', 'airside', 'domestic', '{dating}', now(), now() + interval '2 hours', now() + interval '3 hours'
from generate_series(1, 5) n;
-- Ann and Bob matched and talked; Cat and Dan matched.
insert into social.matches (id, account_lo, account_hi, intent, airport_id) values
 ('ab000000-0000-4000-8000-000000000001', 'a0f00000-0000-4000-8000-000000000001', 'a0f00000-0000-4000-8000-000000000002', 'dating', 'a0000000-0000-0000-0000-0000000000ff'),
 ('cd000000-0000-4000-8000-000000000001', 'a0f00000-0000-4000-8000-000000000003', 'a0f00000-0000-4000-8000-000000000004', 'dating', 'a0000000-0000-0000-0000-0000000000ff');
insert into social.match_reads (match_id, account_id) values
 ('ab000000-0000-4000-8000-000000000001','a0f00000-0000-4000-8000-000000000001'), ('ab000000-0000-4000-8000-000000000001','a0f00000-0000-4000-8000-000000000002'),
 ('cd000000-0000-4000-8000-000000000001','a0f00000-0000-4000-8000-000000000003'), ('cd000000-0000-4000-8000-000000000001','a0f00000-0000-4000-8000-000000000004');
insert into social.messages (match_id, seq, sender_id, client_id, kind, body) values
 ('ab000000-0000-4000-8000-000000000001', 1, 'a0f00000-0000-4000-8000-000000000001', gen_random_uuid(), 'text', 'Hi'),
 ('ab000000-0000-4000-8000-000000000001', 2, 'a0f00000-0000-4000-8000-000000000002', gen_random_uuid(), 'text', 'Send me your number now');
update social.matches set last_seq = 2 where id = 'ab000000-0000-4000-8000-000000000001';

create temp table kv (k text primary key, v text);
grant all on kv to authenticated;
set local role authenticated;

-- ---- Ann reports Bob and blocks him in the same step
set local request.jwt.claims = '{"sub":"a0f00000-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.jwt.claim.sub = 'a0f00000-0000-4000-8000-000000000001';
do $$ declare rid uuid; r record; begin
  rid := api.report('b0f00000-0000-4000-8000-000000000002', 'inappropriate_messages', '  Kept asking for my number  ', true);
  insert into kv values ('r1', rid);
  select * into r from api.my_reports();
  if r.report_id <> rid or r.status <> 'received' or r.reason <> 'inappropriate_messages' then raise exception 'FAIL: my_reports %', r; end if;
  if exists (select 1 from api.chats()) then raise exception 'FAIL: blocked chat still listed'; end if;
  raise notice 'ok: report and block in one step; your reports show the status';
end $$;
reset role;
do $$ declare r safety.reports; begin
  select * into r from safety.reports where id = (select v::uuid from kv where k = 'r1');
  if r.details <> 'Kept asking for my number' or r.priority <> 1 or r.match_id <> 'ab000000-0000-4000-8000-000000000001' then raise exception 'FAIL: report %', r; end if;
  if r.evidence->'profile'->>'headline' <> 'Hello from Bob' or r.evidence->'profile'->'photos'->>0 <> 'bob/p0.jpg' then raise exception 'FAIL: profile evidence %', r.evidence; end if;
  if jsonb_array_length(r.evidence->'messages') <> 2 or r.evidence->'messages'->1->>'from' <> 'reported'
     or r.evidence->'messages'->1->>'body' <> 'Send me your number now' then raise exception 'FAIL: message evidence %', r.evidence->'messages'; end if;
  if not exists (select 1 from social.blocks where blocker_id = 'a0f00000-0000-4000-8000-000000000001' and blocked_id = 'a0f00000-0000-4000-8000-000000000002') then raise exception 'FAIL: not blocked'; end if;
  raise notice 'ok: the profile and the last messages are copied as evidence, senders as reporter/reported';
end $$;

-- ---- Ann reports Bob again: it joins the open report; one person alone doesn't trigger a hold
set local role authenticated;
do $$ declare rid uuid; begin
  rid := api.report('b0f00000-0000-4000-8000-000000000002', 'unsafe', 'He followed me', false);
  if rid::text <> (select v from kv where k = 'r1') then raise exception 'FAIL: second report opened a new case'; end if;
  rid := api.report('b0f00000-0000-4000-8000-000000000002', 'unsafe', null, false);
  if (select count(*) from api.my_reports()) <> 1 then raise exception 'FAIL: repeat reports listed separately'; end if;
end $$;
reset role;
do $$ begin
  if (select details from safety.reports where id = (select v::uuid from kv where k = 'r1')) not like '%Kept asking%He followed me%' then raise exception 'FAIL: details not added'; end if;
  if (select safety_hold_at from core.accounts where id = 'a0f00000-0000-4000-8000-000000000002') is not null then raise exception 'FAIL: one reporter triggered a hold'; end if;
  if (select reason from safety.reports where id = (select v::uuid from kv where k = 'r1')) <> 'unsafe' then raise exception 'FAIL: the more serious reason did not take over'; end if;
  raise notice 'ok: a repeat report joins the open one (the more serious reason wins); one person can''t trigger a hold alone';
end $$;

-- ---- Cat reports Bob as unsafe: two people now, so Bob is held and every trip stays hidden
set local role authenticated;
set local request.jwt.claims = '{"sub":"a0f00000-0000-4000-8000-000000000003","role":"authenticated"}';
set local request.jwt.claim.sub = 'a0f00000-0000-4000-8000-000000000003';
do $$ begin perform api.report('b0f00000-0000-4000-8000-000000000002', 'unsafe', null, false); end $$;
reset role;
do $$ begin
  if (select safety_hold_at from core.accounts where id = 'a0f00000-0000-4000-8000-000000000002') is null then raise exception 'FAIL: no hold after two reporters'; end if;
  if exists (select 1 from trip.sessions where account_id = 'a0f00000-0000-4000-8000-000000000002' and state = 'active') then raise exception 'FAIL: held trip still live'; end if;
  if not exists (select 1 from safety.actions where subject_id = 'a0f00000-0000-4000-8000-000000000002' and kind = 'hide_content') then raise exception 'FAIL: hold not logged'; end if;
  -- a new check-in while held starts hidden
  update trip.sessions set state = 'ended', ended_at = now() where account_id = 'a0f00000-0000-4000-8000-000000000002';
  insert into trip.sessions (account_id, airport_id, terminal_id, zone_id, side, pax_area, live_intents, verified_at, free_until, hard_expires_at, state)
  select account_id, airport_id, terminal_id, zone_id, side, pax_area, live_intents, now(), now() + interval '1 hour', now() + interval '2 hours', 'active'
    from trip.sessions where account_id = 'a0f00000-0000-4000-8000-000000000002' limit 1;
end $$;
set local role authenticated;
set local request.jwt.claims = '{"sub":"a0f00000-0000-4000-8000-000000000002","role":"authenticated"}';
set local request.jwt.claim.sub = 'a0f00000-0000-4000-8000-000000000002';
do $$ begin
  if exists (select 1 from api.my_session() where not hidden) then raise exception 'FAIL: held account has a visible trip'; end if;
  perform api.set_hidden(false);
  raise exception 'FAIL: held account appeared again';
exception when others then if sqlerrm <> 'on_hold' then raise; end if;
  raise notice 'ok: two people reporting "unsafe" hold the account; its trips stay hidden, new or old';
end $$;

-- ---- "uses my photos": Eve's photos are hidden at once; top priority
set local request.jwt.claims = '{"sub":"a0f00000-0000-4000-8000-000000000003","role":"authenticated"}';
set local request.jwt.claim.sub = 'a0f00000-0000-4000-8000-000000000003';
do $$ declare rid uuid; begin
  rid := api.report('b0f00000-0000-4000-8000-000000000005', 'images_of_me', null, false);
  insert into kv values ('r2', rid);
end $$;
reset role;
do $$ begin
  if (select state from core.profile_media where storage_key = 'eve/p0.jpg') <> 'pending_review' then raise exception 'FAIL: photos still shown'; end if;
  if (select priority from safety.reports where id = (select v::uuid from kv where k = 'r2')) <> 0 then raise exception 'FAIL: not top priority'; end if;
  raise notice 'ok: "uses my photos" hides their photos at once, at top priority';
end $$;

-- ---- Cat unmatches Dan: the chat leaves both lists and can't be written to
set local role authenticated;
do $$ begin
  perform api.unmatch('cd000000-0000-4000-8000-000000000001');
  if exists (select 1 from api.chats()) then raise exception 'FAIL: unmatched chat listed for Cat'; end if;
end $$;
set local request.jwt.claims = '{"sub":"a0f00000-0000-4000-8000-000000000004","role":"authenticated"}';
set local request.jwt.claim.sub = 'a0f00000-0000-4000-8000-000000000004';
do $$ begin
  if exists (select 1 from api.chats()) then raise exception 'FAIL: unmatched chat listed for Dan'; end if;
  if (api.badges()->>'unread')::int <> 0 then raise exception 'FAIL: unmatched chat counted'; end if;
  perform api.send_message('cd000000-0000-4000-8000-000000000001', gen_random_uuid(), 'text', 'hello?');
  raise exception 'FAIL: wrote to an unmatched chat';
exception when others then if sqlerrm <> 'chat_closed' then raise; end if;
  raise notice 'ok: unmatch ends the chat for both, quietly';
end $$;

-- ---- Blocked people: Ann sees Bob by first name only and can unblock; nobody else can
set local request.jwt.claims = '{"sub":"a0f00000-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.jwt.claim.sub = 'a0f00000-0000-4000-8000-000000000001';
do $$ declare r record; j text; begin
  select * into r from api.blocked_people();
  if r.first_name <> 'Bob' or r.block_id is null then raise exception 'FAIL: blocked list %', r; end if;
  select json_agg(b)::text into j from api.blocked_people() b;
  if j like '%a0f00000-0000-4000-8000-000000000002%' then raise exception 'FAIL: blocked list leaks the account id'; end if;
  insert into kv values ('blk', r.block_id);
end $$;
set local request.jwt.claims = '{"sub":"a0f00000-0000-4000-8000-000000000003","role":"authenticated"}';
set local request.jwt.claim.sub = 'a0f00000-0000-4000-8000-000000000003';
do $$ begin
  perform api.unblock((select v::uuid from kv where k = 'blk'));
  raise exception 'FAIL: someone else unblocked';
exception when others then if sqlerrm <> 'not_found' then raise; end if;
end $$;
set local request.jwt.claims = '{"sub":"a0f00000-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.jwt.claim.sub = 'a0f00000-0000-4000-8000-000000000001';
do $$ begin
  perform api.unblock((select v::uuid from kv where k = 'blk'));
  if exists (select 1 from api.blocked_people()) then raise exception 'FAIL: still blocked'; end if;
  if exists (select 1 from api.chats()) then raise exception 'FAIL: unblocking brought the chat back'; end if;
  raise notice 'ok: blocked people by first name, unblock by its own id, old chats stay ended';
end $$;
do $$ begin
  perform safety.maybe_hold('a0f00000-0000-4000-8000-000000000005', null);
  raise exception 'FAIL: client ran maybe_hold';
exception when insufficient_privilege then raise notice 'ok: safety helpers are closed to clients';
end $$;

rollback;
