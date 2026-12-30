-- Meetups (migration 0008): which places fit, suggest / change / accept / cancel, members only,
-- safety check-in ("unsafe" opens a case) and the expiry job.
\set ON_ERROR_STOP 1
set search_path = public, extensions;
begin;

insert into geo.airports (id, iata, name, city, country_code, tz, geofence, is_live, source, is_test) values
 ('a0000000-0000-0000-0000-0000000000ee','ZZM','Test','Test','IN','Asia/Kolkata',
  st_multi(st_makeenvelope(50.0,50.0,50.1,50.1,4326))::geography, true, 'test', true);
insert into geo.terminals (id, airport_id, code, name, geofence, source) values
 ('b0000000-0000-0000-0000-0000000000ee','a0000000-0000-0000-0000-0000000000ee','T1','Test terminal',
  st_multi(st_makeenvelope(50.04,50.04,50.06,50.06,4326))::geography, 'test');
insert into geo.zones (id, terminal_id, side, pax_area, code, label) values
 ('c0000000-0000-0000-0000-0000000000e1','b0000000-0000-0000-0000-0000000000ee','airside','domestic','A','Pier A'),
 ('c0000000-0000-0000-0000-0000000000e2','b0000000-0000-0000-0000-0000000000ee','airside','domestic','B','Pier B'),
 ('c0000000-0000-0000-0000-0000000000e3','b0000000-0000-0000-0000-0000000000ee','airside','international','C','Pier C');
insert into geo.walk_times select a.id, b.id, case when a.id = b.id then 2 else 6 end
  from geo.zones a, geo.zones b where a.terminal_id = 'b0000000-0000-0000-0000-0000000000ee' and b.terminal_id = a.terminal_id;
-- V1 café in A and V6 café in B fit. V2 is closed today, V3 is a bar for 25+, V4 is international, V5 isn't public.
insert into geo.venues (id, zone_id, name, category, landmark, min_age, is_public) values
 ('d0000000-0000-4000-8000-0000000000e1','c0000000-0000-0000-0000-0000000000e1','Alpha Café','cafe','by gate A1',0,true),
 ('d0000000-0000-4000-8000-0000000000e2','c0000000-0000-0000-0000-0000000000e1','Closed Café','cafe',null,0,true),
 ('d0000000-0000-4000-8000-0000000000e3','c0000000-0000-0000-0000-0000000000e1','Late Bar','bar',null,25,true),
 ('d0000000-0000-4000-8000-0000000000e4','c0000000-0000-0000-0000-0000000000e3','Intl Café','cafe',null,0,true),
 ('d0000000-0000-4000-8000-0000000000e5','c0000000-0000-0000-0000-0000000000e1','Staff Room','service',null,0,false),
 ('d0000000-0000-4000-8000-0000000000e6','c0000000-0000-0000-0000-0000000000e2','Beta Café','cafe','by the window',0,true);
-- Alpha Café is a partner with a live offer for meetup pairs, so a confirmed meetup there gets a voucher.
insert into partner.partners (id, legal_name, brand_name, kind, billing_email, kyc_state)
 values ('d0000000-0000-4000-8000-0000000000f1','Alpha Foods','Alpha Café','venue','billing@example.test','verified');
update geo.venues set partner_id = 'd0000000-0000-4000-8000-0000000000f1' where id = 'd0000000-0000-4000-8000-0000000000e1';
insert into partner.offers (id, partner_id, scope, title, terms, value_type, value, valid, fee, state)
 values ('f0000000-0000-4000-8000-0000000000f1','d0000000-0000-4000-8000-0000000000f1','meetup_pair',
  '15% off for two','Dine-in','percent',15, tstzrange(now()-interval '1 day', now()+interval '30 days'), '{"type":"flat","inr":20}','live');
insert into partner.offer_venues values ('f0000000-0000-4000-8000-0000000000f1','d0000000-0000-4000-8000-0000000000e1');
-- Open all day, every day, so the tests don't depend on the time they run.
insert into geo.venue_hours (venue_id, dow, opens, closes)
select v.id, d, '00:00', '23:59:59' from geo.venues v, generate_series(0, 6) d
 where v.id::text like 'd0000000-0000-4000-8000-0000000000e%';
insert into geo.venue_closures (venue_id, during, reason) values
 ('d0000000-0000-4000-8000-0000000000e2', tstzrange(now() - interval '1 hour', now() + interval '1 day'), 'refit');

-- Dee (30) in Zone A, Eli (22) in Zone B, matched for dating. Fay is not in their chat.
insert into auth.users (id, aud, role, email) values
 ('d1111111-0000-4000-8000-0000000000e1','authenticated','authenticated','dee2@example.test'),
 ('e2222222-0000-4000-8000-0000000000e2','authenticated','authenticated','eli2@example.test'),
 ('f3333333-0000-4000-8000-0000000000e3','authenticated','authenticated','fay2@example.test');
insert into core.accounts (id, state, first_name, birth_date) values
 ('d1111111-0000-4000-8000-0000000000e1','active','Dee', now() - interval '30 years'),
 ('e2222222-0000-4000-8000-0000000000e2','active','Eli', now() - interval '22 years'),
 ('f3333333-0000-4000-8000-0000000000e3','active','Fay', now() - interval '35 years');
insert into core.profiles (account_id, intent, first_name, gender, show_me) values
 ('d1111111-0000-4000-8000-0000000000e1','dating','Dee','woman','{man}'),
 ('e2222222-0000-4000-8000-0000000000e2','dating','Eli','man','{woman}'),
 ('f3333333-0000-4000-8000-0000000000e3','dating','Fay','woman','{man}');
insert into trip.sessions (account_id, airport_id, terminal_id, zone_id, side, pax_area, live_intents, verified_at, free_until, hard_expires_at)
values
 ('d1111111-0000-4000-8000-0000000000e1','a0000000-0000-0000-0000-0000000000ee','b0000000-0000-0000-0000-0000000000ee','c0000000-0000-0000-0000-0000000000e1',
  'airside','domestic','{dating}', now(), now() + interval '2 hours', now() + interval '3 hours'),
 ('e2222222-0000-4000-8000-0000000000e2','a0000000-0000-0000-0000-0000000000ee','b0000000-0000-0000-0000-0000000000ee','c0000000-0000-0000-0000-0000000000e2',
  'airside','domestic','{dating}', now(), now() + interval '2 hours', now() + interval '3 hours'),
 ('f3333333-0000-4000-8000-0000000000e3','a0000000-0000-0000-0000-0000000000ee','b0000000-0000-0000-0000-0000000000ee','c0000000-0000-0000-0000-0000000000e1',
  'airside','domestic','{dating}', now(), now() + interval '2 hours', now() + interval '3 hours');
insert into social.matches (id, account_lo, account_hi, intent, airport_id)
values ('a1a1a1a1-0000-4000-8000-0000000000e1', 'd1111111-0000-4000-8000-0000000000e1', 'e2222222-0000-4000-8000-0000000000e2',
        'dating', 'a0000000-0000-0000-0000-0000000000ee');
insert into social.match_reads (match_id, account_id) values
 ('a1a1a1a1-0000-4000-8000-0000000000e1','d1111111-0000-4000-8000-0000000000e1'),
 ('a1a1a1a1-0000-4000-8000-0000000000e1','e2222222-0000-4000-8000-0000000000e2');

create temp table kv (k text primary key, v text);
grant all on kv to authenticated;
set local role authenticated;
set local request.jwt.claims = '{"sub":"d1111111-0000-4000-8000-0000000000e1","role":"authenticated"}';
set local request.jwt.claim.sub = 'd1111111-0000-4000-8000-0000000000e1';

do $$ declare names text; r record; begin
  select string_agg(name, ',' order by name) into names from api.meetup_options('a1a1a1a1-0000-4000-8000-0000000000e1');
  if names <> 'Alpha Café,Beta Café' then raise exception 'FAIL: options %', names; end if;
  select * into r from api.meetup_options('a1a1a1a1-0000-4000-8000-0000000000e1') where name = 'Alpha Café';
  if r.walk_min <> 8 or r.slots <> array[0, 15, 30] or not r.open_now then raise exception 'FAIL: option %', r; end if;
  raise notice 'ok: options are open, public, on both sides of security and allowed for both ages';
end $$;

reset role;
update trip.sessions set free_until = now() + interval '50 minutes' where account_id = 'e2222222-0000-4000-8000-0000000000e2';
set local role authenticated;
do $$ declare r record; begin
  select * into r from api.meetup_options('a1a1a1a1-0000-4000-8000-0000000000e1') where name = 'Alpha Café';
  if r.slots <> array[0] then raise exception 'FAIL: short free time gave slots %', r.slots; end if;
  raise notice 'ok: a meetup must end 10 minutes before the first of you leaves';
end $$;
reset role;
update trip.sessions set free_until = now() + interval '2 hours' where account_id = 'e2222222-0000-4000-8000-0000000000e2';
set local role authenticated;

-- ---- Dee suggests Alpha Café in 15 minutes
do $$ declare j jsonb; n int; begin
  j := api.propose_meetup('a1a1a1a1-0000-4000-8000-0000000000e1', 'd0000000-0000-4000-8000-0000000000e1', now() + interval '15 minutes');
  insert into kv values ('mu', j->>'meetup_id');
  if j->>'state' <> 'proposed' or (j->>'version')::int <> 1 or not (j->>'mine')::boolean or j->'venue'->>'name' <> 'Alpha Café' then raise exception 'FAIL: proposal %', j; end if;
  select count(*) into n from api.thread('a1a1a1a1-0000-4000-8000-0000000000e1') t where t.kind = 'meetup_card' and t.payload->>'event' = 'proposed';
  if n <> 1 then raise exception 'FAIL: no card in the chat'; end if;
  begin perform api.accept_meetup((select v::uuid from kv where k = 'mu'), 1); raise exception 'FAIL: accepted own suggestion';
  exception when others then if sqlerrm <> 'not_allowed' then raise; end if; end;
  begin perform api.propose_meetup('a1a1a1a1-0000-4000-8000-0000000000e1', 'd0000000-0000-4000-8000-0000000000e3', now() + interval '15 minutes');
    raise exception 'FAIL: suggested a place that does not fit';
  exception when others then if sqlerrm <> 'meetup_does_not_fit' then raise; end if; end;
  begin perform api.send_message('a1a1a1a1-0000-4000-8000-0000000000e1', gen_random_uuid(), 'meetup_card', 'fake', '{}');
    raise exception 'FAIL: client wrote a card';
  exception when others then if sqlerrm <> 'bad_kind' then raise; end if; end;
  raise notice 'ok: a suggestion posts a card; you can''t accept your own or suggest a place that doesn''t fit';
end $$;

-- ---- Eli changes it to Beta Café now; the old version can't be accepted any more
set local request.jwt.claims = '{"sub":"e2222222-0000-4000-8000-0000000000e2","role":"authenticated"}';
set local request.jwt.claim.sub = 'e2222222-0000-4000-8000-0000000000e2';
do $$ declare j jsonb; begin
  j := api.propose_meetup('a1a1a1a1-0000-4000-8000-0000000000e1', 'd0000000-0000-4000-8000-0000000000e6', now());
  if j->>'meetup_id' <> (select v from kv where k = 'mu') or (j->>'version')::int <> 2 then raise exception 'FAIL: change made a new meetup %', j; end if;
  raise notice 'ok: changing a suggestion bumps its version';
end $$;
set local request.jwt.claims = '{"sub":"d1111111-0000-4000-8000-0000000000e1","role":"authenticated"}';
set local request.jwt.claim.sub = 'd1111111-0000-4000-8000-0000000000e1';
do $$ declare id uuid := (select v::uuid from kv where k = 'mu'); j jsonb; begin
  begin perform api.accept_meetup(id, 1); raise exception 'FAIL: accepted an old version';
  exception when others then if sqlerrm <> 'stale_proposal' then raise; end if; end;
  perform api.accept_meetup(id, 2);
  j := api.meetup(id);
  if j->>'state' <> 'confirmed' or j->'other'->>'first_name' <> 'Eli' or j->'venue'->>'name' <> 'Beta Café' then raise exception 'FAIL: confirmed %', j; end if;
  if (api.next_meetup()->>'meetup_id') <> id::text then raise exception 'FAIL: next meetup'; end if;
  if (select count(*) from api.thread('a1a1a1a1-0000-4000-8000-0000000000e1') t where t.kind = 'meetup_card') <> 3 then raise exception 'FAIL: cards'; end if;
  raise notice 'ok: an old version can''t be accepted; the current one confirms and shows as your next meetup';
end $$;

-- ---- Fay can't see or change it
set local request.jwt.claims = '{"sub":"f3333333-0000-4000-8000-0000000000e3","role":"authenticated"}';
set local request.jwt.claim.sub = 'f3333333-0000-4000-8000-0000000000e3';
do $$ declare id uuid := (select v::uuid from kv where k = 'mu'); begin
  begin perform api.meetup(id); raise exception 'FAIL: Fay read the meetup';
  exception when others then if sqlerrm <> 'not_a_member' then raise; end if; end;
  begin perform api.cancel_meetup(id); raise exception 'FAIL: Fay cancelled it';
  exception when others then if sqlerrm <> 'not_a_member' then raise; end if; end;
  begin perform api.meetup_options('a1a1a1a1-0000-4000-8000-0000000000e1'); raise exception 'FAIL: Fay listed options';
  exception when others then if sqlerrm <> 'not_a_member' then raise; end if; end;
  if api.pending_checkin() is not null then raise exception 'FAIL: Fay has a check-in'; end if;
  raise notice 'ok: only the two people can see or change a meetup';
end $$;
do $$ begin
  perform social.post('a1a1a1a1-0000-4000-8000-0000000000e1', 'f3333333-0000-4000-8000-0000000000e3', gen_random_uuid(), 'text', 'x', null);
  raise exception 'FAIL: client ran social.post';
exception when insufficient_privilege then raise notice 'ok: meetup helpers are closed to clients';
end $$;

-- ---- before the start there's nothing to check in on
reset role;
update social.meetups set starts_at = now() + interval '10 minutes' where id = (select v::uuid from kv where k = 'mu');
set local role authenticated;
set local request.jwt.claims = '{"sub":"d1111111-0000-4000-8000-0000000000e1","role":"authenticated"}';
set local request.jwt.claim.sub = 'd1111111-0000-4000-8000-0000000000e1';
do $$ begin
  perform api.meetup_checkin((select v::uuid from kv where k = 'mu'), 'great');
  raise exception 'FAIL: checked in before the start';
exception when others then if sqlerrm <> 'too_early' then raise; end if; raise notice 'ok: no check-in before the meetup starts';
end $$;

-- ---- 40 minutes later: the check-in is due; "unsafe" opens a top-priority case
reset role;
update social.meetups set starts_at = now() - interval '40 minutes', ends_by = now() - interval '10 minutes' where id = (select v::uuid from kv where k = 'mu');
set local role authenticated;
set local request.jwt.claims = '{"sub":"d1111111-0000-4000-8000-0000000000e1","role":"authenticated"}';
set local request.jwt.claim.sub = 'd1111111-0000-4000-8000-0000000000e1';
do $$ declare id uuid := (select v::uuid from kv where k = 'mu'); begin
  if (api.pending_checkin()->>'meetup_id') <> id::text then raise exception 'FAIL: no check-in due'; end if;
  begin perform api.meetup_checkin(id, 'meh'); raise exception 'FAIL: odd outcome accepted';
  exception when others then if sqlerrm <> 'bad_outcome' then raise; end if; end;
  perform api.meetup_checkin(id, 'unsafe', 1, 'He followed me to the gate.');
  perform api.meetup_checkin(id, 'great', 5, null);        -- a second answer is ignored
  if api.pending_checkin() is not null then raise exception 'FAIL: still due after answering'; end if;
  raise notice 'ok: the check-in is due 30 minutes after the start and is answered once';
end $$;
reset role;
do $$ declare c safety.cases; r safety.reports; begin
  select * into r from safety.reports where details = 'He followed me to the gate.';
  select * into c from safety.cases where id = r.case_id;
  if r.reason <> 'unsafe' or r.reported_id <> 'e2222222-0000-4000-8000-0000000000e2' or c.priority <> 0
     or c.sla_due_at > now() + interval '61 minutes' or r.evidence->>'meetup_id' is null then raise exception 'FAIL: case % %', c, r; end if;
  if (select outcome from social.meetup_checkins where account_id = 'd1111111-0000-4000-8000-0000000000e1') <> 'unsafe' then raise exception 'FAIL: answer changed'; end if;
  raise notice 'ok: "I felt unsafe" opens a priority-0 case about the other person, with the meetup as evidence';
end $$;

-- ---- expiry job: confirmed → completed after its end; an unaccepted suggestion lapses; cancel; trip end
do $$ begin perform trip.expire_sessions(); end $$;
do $$ begin
  if (select state from social.meetups where id = (select v::uuid from kv where k = 'mu')) <> 'completed' then raise exception 'FAIL: not completed'; end if;
end $$;
-- ---- the voucher follows the meetup: a change voids it, and so does a trip ending (below)
set local role authenticated;
do $$ declare j jsonb; begin
  j := api.propose_meetup('a1a1a1a1-0000-4000-8000-0000000000e1', 'd0000000-0000-4000-8000-0000000000e1', now() + interval '15 minutes');
  insert into kv values ('mv', j->>'meetup_id');
end $$;
set local request.jwt.claims = '{"sub":"e2222222-0000-4000-8000-0000000000e2","role":"authenticated"}';
set local request.jwt.claim.sub = 'e2222222-0000-4000-8000-0000000000e2';
do $$ begin
  if api.accept_meetup((select v::uuid from kv where k = 'mv'), 1) is null then raise exception 'FAIL: no voucher at the partner café'; end if;
  perform api.propose_meetup('a1a1a1a1-0000-4000-8000-0000000000e1', 'd0000000-0000-4000-8000-0000000000e6', now() + interval '15 minutes');
end $$;
reset role;
do $$ begin
  if exists (select 1 from partner.vouchers where meetup_id = (select v::uuid from kv where k = 'mv') and state = 'issued') then
    raise exception 'FAIL: voucher kept after the meetup changed'; end if;
  raise notice 'ok: changing a confirmed meetup voids its voucher';
end $$;
set local role authenticated;
set local request.jwt.claims = '{"sub":"d1111111-0000-4000-8000-0000000000e1","role":"authenticated"}';
set local request.jwt.claim.sub = 'd1111111-0000-4000-8000-0000000000e1';
do $$ begin perform api.cancel_meetup((select v::uuid from kv where k = 'mv')); end $$;
reset role;

set local role authenticated;
do $$ declare j jsonb; begin
  j := api.propose_meetup('a1a1a1a1-0000-4000-8000-0000000000e1', 'd0000000-0000-4000-8000-0000000000e1', now());
  insert into kv values ('mu2', j->>'meetup_id');
end $$;
reset role;
update social.meetups set starts_at = now() - interval '10 minutes' where id = (select v::uuid from kv where k = 'mu2');
do $$ begin perform trip.expire_sessions(); end $$;
do $$ begin
  if (select state from social.meetups where id = (select v::uuid from kv where k = 'mu2')) <> 'expired' then raise exception 'FAIL: suggestion did not lapse'; end if;
end $$;
set local role authenticated;
do $$ declare j jsonb; begin
  j := api.propose_meetup('a1a1a1a1-0000-4000-8000-0000000000e1', 'd0000000-0000-4000-8000-0000000000e1', now() + interval '15 minutes');
  perform api.cancel_meetup((j->>'meetup_id')::uuid);
  if api.current_meetup('a1a1a1a1-0000-4000-8000-0000000000e1') is not null then raise exception 'FAIL: cancelled meetup still open'; end if;
  j := api.propose_meetup('a1a1a1a1-0000-4000-8000-0000000000e1', 'd0000000-0000-4000-8000-0000000000e1', now() + interval '15 minutes');
  insert into kv values ('mu3', j->>'meetup_id');
  raise notice 'ok: done meetups complete, unaccepted ones lapse, either person can cancel';
end $$;
set local request.jwt.claims = '{"sub":"e2222222-0000-4000-8000-0000000000e2","role":"authenticated"}';
set local request.jwt.claim.sub = 'e2222222-0000-4000-8000-0000000000e2';
do $$ begin
  perform api.accept_meetup((select v::uuid from kv where k = 'mu3'), 1);
  perform api.end_session();
end $$;
reset role;
do $$ begin perform trip.expire_sessions(); end $$;
do $$ begin
  if (select state from social.meetups where id = (select v::uuid from kv where k = 'mu3')) <> 'cancelled' then raise exception 'FAIL: meetup kept after a trip ended'; end if;
  if exists (select 1 from partner.vouchers where meetup_id = (select v::uuid from kv where k = 'mu3') and state = 'issued') then
    raise exception 'FAIL: voucher kept after a trip ended'; end if;
  raise notice 'ok: a meetup and its voucher are cancelled when one of the two trips ends';
end $$;

-- ---- after a block, the safety check-in still loads for the person who hasn't answered
insert into social.blocks (blocker_id, blocked_id) values ('d1111111-0000-4000-8000-0000000000e1', 'e2222222-0000-4000-8000-0000000000e2');
set local role authenticated;
do $$ declare j jsonb; begin
  j := api.pending_checkin();
  if j is null or (api.meetup((j->>'meetup_id')::uuid))->>'meetup_id' is null then raise exception 'FAIL: check-in unreadable after a block'; end if;
  raise notice 'ok: the check-in still loads after a block';
end $$;

rollback;
