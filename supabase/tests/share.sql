-- Meetup sharing (migration 0010): only members share confirmed meetups; the page has names, place and
-- time but no ids or photos; stopped, old and unknown links all look the same; anon can call nothing else.
\set ON_ERROR_STOP 1
set search_path = public, extensions;
begin;

insert into geo.airports (id, iata, name, city, country_code, tz, geofence, is_live, source, is_test) values
 ('a0000000-0000-0000-0000-0000000000a5','ZZS','Share Test','Test','IN','Asia/Kolkata',
  st_multi(st_makeenvelope(70.0,70.0,70.1,70.1,4326))::geography, true, 'test', true);
insert into geo.terminals (id, airport_id, code, name, geofence, source) values
 ('b0000000-0000-0000-0000-0000000000a5','a0000000-0000-0000-0000-0000000000a5','T3','Terminal 3',
  st_multi(st_makeenvelope(70.04,70.04,70.06,70.06,4326))::geography, 'test');
insert into geo.zones (id, terminal_id, side, pax_area, code, label) values
 ('c0000000-0000-0000-0000-0000000000a5','b0000000-0000-0000-0000-0000000000a5','airside','domestic','B','Pier B');
insert into geo.venues (id, zone_id, name, category, landmark) values
 ('d0000000-0000-4000-8000-0000000000a5','c0000000-0000-0000-0000-0000000000a5','Runway Café','cafe','near the bookshop');
insert into auth.users (id, aud, role, email) values
 ('a5000000-0000-4000-8000-000000000001','authenticated','authenticated','s1@example.test'),
 ('a5000000-0000-4000-8000-000000000002','authenticated','authenticated','s2@example.test'),
 ('a5000000-0000-4000-8000-000000000003','authenticated','authenticated','s3@example.test');
insert into core.accounts (id, state, first_name, birth_date) values
 ('a5000000-0000-4000-8000-000000000001','active','Mila', now() - interval '27 years'),
 ('a5000000-0000-4000-8000-000000000002','active','Ryan', now() - interval '29 years'),
 ('a5000000-0000-4000-8000-000000000003','active','Fay',  now() - interval '30 years');
insert into core.profiles (account_id, intent, first_name, gender, show_me) values
 ('a5000000-0000-4000-8000-000000000001','dating','Mila','woman','{man}'),
 ('a5000000-0000-4000-8000-000000000002','dating','Ryan','man','{woman}');
insert into core.profile_media (profile_id, storage_key, position, state)
select id, 'ryan/p0.jpg', 0, 'approved' from core.profiles where first_name = 'Ryan';
insert into social.matches (id, account_lo, account_hi, intent, airport_id) values
 ('a5a5a5a5-0000-4000-8000-000000000001','a5000000-0000-4000-8000-000000000001','a5000000-0000-4000-8000-000000000002','dating','a0000000-0000-0000-0000-0000000000a5');
insert into social.meetups (id, match_id, venue_id, starts_at, ends_by, proposed_by, state) values
 ('a5a5a5a5-0000-4000-8000-0000000000e1','a5a5a5a5-0000-4000-8000-000000000001','d0000000-0000-4000-8000-0000000000a5',
  now() + interval '10 minutes', now() + interval '40 minutes', 'a5000000-0000-4000-8000-000000000002', 'confirmed'),
 ('a5a5a5a5-0000-4000-8000-0000000000e2','a5a5a5a5-0000-4000-8000-000000000001','d0000000-0000-4000-8000-0000000000a5',
  now() - interval '10 minutes', now() + interval '20 minutes', 'a5000000-0000-4000-8000-000000000002', 'expired');

create temp table kv (k text primary key, v text);
grant all on kv to authenticated, anon;
set local role authenticated;
set local request.jwt.claims = '{"sub":"a5000000-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.jwt.claim.sub = 'a5000000-0000-4000-8000-000000000001';
do $$ declare tok text; again text; begin
  tok := api.share_meetup('a5a5a5a5-0000-4000-8000-0000000000e1');
  if length(tok) < 30 or tok ~ '[+/=]' then raise exception 'FAIL: token %', tok; end if;
  again := api.share_meetup('a5a5a5a5-0000-4000-8000-0000000000e1');
  if again <> tok then raise exception 'FAIL: a second share made a new link'; end if;
  insert into kv values ('tok', tok);
  begin perform api.share_meetup('a5a5a5a5-0000-4000-8000-0000000000e2'); raise exception 'FAIL: shared a lapsed suggestion';
  exception when others then if sqlerrm <> 'not_shareable' then raise; end if; end;
  raise notice 'ok: a confirmed meetup gives you one URL-safe link; others can''t be shared';
end $$;
set local request.jwt.claims = '{"sub":"a5000000-0000-4000-8000-000000000003","role":"authenticated"}';
set local request.jwt.claim.sub = 'a5000000-0000-4000-8000-000000000003';
do $$ begin
  perform api.share_meetup('a5a5a5a5-0000-4000-8000-0000000000e1');
  raise exception 'FAIL: someone else shared the meetup';
exception when others then if sqlerrm <> 'not_a_member' then raise; end if;
  raise notice 'ok: only the two people can share it';
end $$;

-- ---- the trusted contact's page, signed out
reset role;
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
do $$ declare j jsonb; begin
  j := api.shared_meetup((select v from kv where k = 'tok'));
  if not (j->>'live')::boolean or j->>'sharer' <> 'Mila' or j->>'other' <> 'Ryan' or j->>'place' <> 'Runway Café'
     or j->>'zone' <> 'B' or j->>'terminal' <> 'T3' or j->>'airport' <> 'ZZS' then raise exception 'FAIL: page %', j; end if;
  if j::text ~ '[0-9a-f]{8}-[0-9a-f]{4}-' or j::text like '%.jpg%' then raise exception 'FAIL: page leaks ids or photos %', j; end if;
  if (api.shared_meetup('nope'))->>'live' <> 'false' then raise exception 'FAIL: unknown token'; end if;
  raise notice 'ok: the page shows names, place, zone and time, no ids or photos; unknown links say nothing';
end $$;
do $$ begin
  perform api.my_session();
  raise exception 'FAIL: anon ran another api function';
exception when insufficient_privilege then null;
end $$;
do $$ declare n int; begin
  select count(*) into n from pg_proc p join pg_namespace s on s.oid = p.pronamespace
   where s.nspname = 'api' and has_function_privilege('anon', p.oid, 'execute');
  if n <> 1 then raise exception 'FAIL: anon can run % api functions', n; end if;
  raise notice 'ok: signed out, only the share page''s function can be called';
end $$;

-- ---- cancelled shows as cancelled; stopped and old links go quiet
reset role;
update social.meetups set state = 'cancelled' where id = 'a5a5a5a5-0000-4000-8000-0000000000e1';
set local role anon;
do $$ begin
  if (api.shared_meetup((select v from kv where k = 'tok')))->>'state' <> 'cancelled' then raise exception 'FAIL: cancelled not shown'; end if;
end $$;
reset role;
update social.meetups set state = 'confirmed', ends_by = now() - interval '31 minutes' where id = 'a5a5a5a5-0000-4000-8000-0000000000e1';
set local role anon;
do $$ begin
  if (api.shared_meetup((select v from kv where k = 'tok')))->>'live' <> 'false' then raise exception 'FAIL: old link still live'; end if;
end $$;
reset role;
update social.meetups set ends_by = now() + interval '40 minutes' where id = 'a5a5a5a5-0000-4000-8000-0000000000e1';
set local role authenticated;
set local request.jwt.claims = '{"sub":"a5000000-0000-4000-8000-000000000001","role":"authenticated"}';
set local request.jwt.claim.sub = 'a5000000-0000-4000-8000-000000000001';
do $$ declare tok text; begin
  if api.my_share('a5a5a5a5-0000-4000-8000-0000000000e1') is distinct from (select v from kv where k = 'tok') then raise exception 'FAIL: my_share'; end if;
  perform api.stop_sharing('a5a5a5a5-0000-4000-8000-0000000000e1');
  if api.my_share('a5a5a5a5-0000-4000-8000-0000000000e1') is not null then raise exception 'FAIL: my_share after stop'; end if;
  tok := api.share_meetup('a5a5a5a5-0000-4000-8000-0000000000e1');
  if tok = (select v from kv where k = 'tok') then raise exception 'FAIL: sharing again brought the old link back'; end if;
  insert into kv values ('tok2', tok);
end $$;
set local role anon;
do $$ begin
  if (api.shared_meetup((select v from kv where k = 'tok')))->>'live' <> 'false' then raise exception 'FAIL: stopped link still live'; end if;
  if (api.shared_meetup((select v from kv where k = 'tok2')))->>'live' <> 'true' then raise exception 'FAIL: new link not live'; end if;
  raise notice 'ok: cancelled shows as cancelled; a stopped link stays dead, and sharing again makes a new one';
end $$;

rollback;
