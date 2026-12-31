-- End-to-end scenario test for the Hopover schema (synthetic data only).
-- Run as superuser; switches to role `authenticated` with a JWT sub to act as each traveller.
\set ON_ERROR_STOP 1
set search_path = public, extensions;
begin;

-- reference data: a synthetic airport where DEL T3 is (the real DEL rows come from migration 0020)
insert into geo.airports (id, iata, name, city, country_code, tz, geofence, is_live) values
 ('a0000000-0000-0000-0000-000000000001','ZZE','Synthetic Delhi','Delhi','IN','Asia/Kolkata',
  st_multi(st_makeenvelope(77.07,28.53,77.12,28.58,4326))::geography, true);
insert into geo.terminals (id, airport_id, code, name, geofence) values
 ('b0000000-0000-0000-0000-000000000003','a0000000-0000-0000-0000-000000000001','T3','Terminal 3',
  st_multi(st_makeenvelope(77.080,28.550,77.090,28.560,4326))::geography);
insert into geo.zones (id, terminal_id, side, code, label) values
 ('c000000b-0000-0000-0000-000000000000','b0000000-0000-0000-0000-000000000003','airside','B','Cafés');
insert into partner.partners (id, legal_name, brand_name, kind, billing_email, kyc_state)
 values ('d0000000-0000-0000-0000-000000000001','Runway Foods Pvt Ltd','Runway Café','venue','billing@example.test','verified');
insert into geo.venues (id, zone_id, name, category, landmark, partner_id) values
 ('e0000000-0000-0000-0000-000000000001','c000000b-0000-0000-0000-000000000000','Runway Café','cafe','near the bookshop','d0000000-0000-0000-0000-000000000001');
insert into partner.offers (id, partner_id, scope, title, terms, value_type, value, valid, fee, state)
 values ('f0000000-0000-0000-0000-000000000001','d0000000-0000-0000-0000-000000000001','meetup_pair',
  '15% off for two','Dine-in, one per meetup','percent',15, tstzrange(now()-interval '1 day', now()+interval '30 days'),
  '{"type":"flat","inr":20}','live');
insert into partner.offer_venues values ('f0000000-0000-0000-0000-000000000001','e0000000-0000-0000-0000-000000000001');
-- open all day, so accepting the meetup doesn't depend on the time the test runs
insert into geo.venue_hours (venue_id, dow, opens, closes)
  select 'e0000000-0000-0000-0000-000000000001', d, '00:00', '23:59:59' from generate_series(0, 6) d;

-- people: Mila (woman, likes men), Ryan (man, likes women), one cashier
insert into auth.users (id, aud, role, email) values
 ('11111111-1111-1111-1111-111111111111','authenticated','authenticated','u1@example.test'),
 ('22222222-2222-2222-2222-222222222222','authenticated','authenticated','u2@example.test'),
 ('99999999-9999-9999-9999-999999999999','authenticated','authenticated','u9@example.test');
insert into core.accounts (id, state, birth_date, is_selfie_verified) values
 ('11111111-1111-1111-1111-111111111111','active','1999-03-01',true),
 ('22222222-2222-2222-2222-222222222222','active','1997-07-12',true);
insert into core.profiles (id, account_id, intent, first_name, gender, show_me) values
 ('a1111111-0000-0000-0000-000000000001','11111111-1111-1111-1111-111111111111','dating','Mila','woman','{man}'),
 ('a2222222-0000-0000-0000-000000000002','22222222-2222-2222-2222-222222222222','dating','Ryan','man','{woman}');
insert into partner.partner_users values ('d0000000-0000-0000-0000-000000000001','99999999-9999-9999-9999-999999999999','cashier',null);

grant usage on schema extensions to authenticated;
create temp table r (k text, v text);
grant all on r to authenticated;

-- under-18 account must be rejected by the constraint
do $$ begin
  insert into core.accounts (id, birth_date) values ('99999999-9999-9999-9999-999999999999', now()::date - interval '17 years');
  raise exception 'FAIL: minor accepted';
exception when check_violation then raise notice 'ok: minor rejected';
end $$;

set local role authenticated;

-- 1. outside the airport is refused
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}'; set local request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
do $$ begin
  perform api.check_in(19.09, 72.87, 20, 'c000000b-0000-0000-0000-000000000000', now()+interval '1 hour', '{dating}');
  raise exception 'FAIL: outside accepted';
exception when others then if sqlerrm <> 'outside_airport' then raise; end if; raise notice 'ok: outside_airport';
end $$;

-- 2. both check in at T3 zone B
select api.check_in(28.555, 77.085, 25, 'c000000b-0000-0000-0000-000000000000', now()+interval '50 minutes', '{dating}') is not null as mila_in;
set local request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}'; set local request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
select api.check_in(28.556, 77.086, 30, 'c000000b-0000-0000-0000-000000000000', now()+interval '90 minutes', '{dating}') is not null as ryan_in;

-- 3. Ryan discovers Mila; result exposes no account id / flight
select first_name, age, zone_code, overlap_min, free_label from api.discover('dating');

-- 4. Ryan likes Mila (pending), Mila likes back → match
select (api.send_like('a1111111-0000-0000-0000-000000000001','prompt',null,1,'Coffee?',null,gen_random_uuid())).match_id is null as pending;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}'; set local request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
insert into r select 'match', (api.send_like('a2222222-0000-0000-0000-000000000002','profile',null,1,null,null,gen_random_uuid())).match_id;
select count(*) = 1 as one_match from r where k='match' and v is not null;

-- 5. messages: idempotent by client id, sequenced
insert into r values ('cid', gen_random_uuid());
select (api.send_message((select v::uuid from r where k='match'), (select v::uuid from r where k='cid'), 'text', 'Runway Café?')).seq as seq1;
select (api.send_message((select v::uuid from r where k='match'), (select v::uuid from r where k='cid'), 'text', 'Runway Café?')).seq as seq1_replay;

-- 6. meetup proposed by Mila (direct insert stands in for api.propose_meetup), accepted by Ryan → voucher
reset role;
insert into social.meetups (id, match_id, venue_id, starts_at, ends_by, proposed_by)
 select 'aaaaaaaa-0000-0000-0000-00000000000a', v::uuid, 'e0000000-0000-0000-0000-000000000001', now()+interval '5 minutes', now()+interval '35 minutes',
        '11111111-1111-1111-1111-111111111111' from r where k='match';
set local role authenticated;
set local request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}'; set local request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
insert into r select 'voucher', api.accept_meetup('aaaaaaaa-0000-0000-0000-00000000000a', 1);
reset role;
-- what the app's QR shows right now (plan 14: the code changes every 30 s)
insert into r select 'qr', 'HOP1:' || x.id || ':' || partner.code_at(partner.display_key(x), partner.step_now())
  from partner.vouchers x where x.id = (select v::uuid from r where k='voucher');
select (select v from r where k='voucher') is not null as voucher_issued;

-- 7. cashier redeems with bill ₹600 → 15% = ₹90 off, fee ₹20; second redeem fails
set local role authenticated;
set local request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999999","role":"authenticated"}'; set local request.jwt.claim.sub = '99999999-9999-9999-9999-999999999999';
select api.check_voucher((select v from r where k='qr'), 'e0000000-0000-0000-0000-000000000001')->>'title' as checked;
select offer_title, discount from api.redeem_voucher((select v::uuid from r where k='voucher'), 'e0000000-0000-0000-0000-000000000001', 600);
do $$ begin
  perform api.check_voucher((select v from r where k='qr'), 'e0000000-0000-0000-0000-000000000001');
  raise exception 'FAIL: double redeem';
exception when others then if sqlerrm not like 'voucher_redeemed' then raise; end if; raise notice 'ok: double redeem blocked';
end $$;

-- 8. Mila blocks Ryan → Ryan can no longer message
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}'; set local request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
select api.block('a2222222-0000-0000-0000-000000000002');
set local request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}'; set local request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
do $$ begin
  perform api.send_message((select v::uuid from r where k='match'), gen_random_uuid(), 'text', 'hello?');
  raise exception 'FAIL: blocked message sent';
exception when others then if sqlerrm <> 'chat_closed' then raise; end if; raise notice 'ok: chat_closed after block';
end $$;
select count(*) = 0 as hidden_after_block from api.discover('dating');

-- 9. clients cannot read private tables directly
do $$ begin
  perform 1 from trip.travel_private limit 1;
  raise exception 'FAIL: travel_private readable';
exception when insufficient_privilege then raise notice 'ok: travel_private denied';
end $$;

-- 10. a report about photos hides them at once and opens an urgent case
reset role;
insert into core.profile_media (profile_id, storage_key, position, state) values ('a2222222-0000-0000-0000-000000000002','k1',0,'approved');
set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}'; set local request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
select api.report('a2222222-0000-0000-0000-000000000002','images_of_me','That is my photo') is not null as reported;
do $$ begin perform safety.close_account('22222222-2222-2222-2222-222222222222','x'); raise exception 'FAIL: client closed an account';
exception when insufficient_privilege then raise notice 'ok: clients cannot close accounts directly'; end $$;
reset role;
select state = 'pending_review' as photo_hidden from core.profile_media where storage_key = 'k1';
select priority = 0 and sla_due_at <= now() + interval '1 hour' as urgent_case from safety.cases;

-- 11. deleting the reported account erases the profile and chat, keeps evidence and locked registration details 180 days
select safety.close_account('22222222-2222-2222-2222-222222222222', '\xdeadbeef');
select (select count(*) from core.profiles where account_id = '22222222-2222-2222-2222-222222222222') = 0
   and (select count(*) from social.messages) = 0 as profile_and_chat_gone;
select reported_id is null and subject_ref = '22222222-2222-2222-2222-222222222222' and retain_until > now() + interval '179 days' as report_kept from safety.reports;
select retain_until > now() + interval '179 days' as registration_locked from safety.registration_archive;
update safety.registration_archive set retain_until = now() - interval '1 day';
select safety.purge_expired();
select count(*) = 0 as purged_when_due from safety.registration_archive;
update safety.reports set retain_until = now() - interval '1 day'; select safety.purge_expired();
select count(*) = 1 as kept_while_case_open from safety.reports;
update safety.cases set closed_at = now() - interval '181 days'; select safety.purge_expired();
select (select count(*) from safety.reports) = 0 and (select count(*) from safety.cases) = 0 as old_case_erased;

-- 12. complaint deadlines
insert into safety.grievances (contact, details, kind) values ('a@example.test','x','intimate_or_impersonation'),('b@example.test','x','unlawful_content'),('c@example.test','x','other');
select bool_and(act_by - received_at = case kind when 'intimate_or_impersonation' then interval '2 hours' when 'unlawful_content' then interval '36 hours' else interval '7 days' end) as deadlines_ok from safety.grievances;

select source, amount from finance.ledger;
rollback;
