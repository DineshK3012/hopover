-- Perks and vouchers (migration 0018).
\set ON_ERROR_STOP 1
set search_path = public, extensions;
begin;

-- One terminal, a partner café (Pk Café) and a café that isn't a partner (Other Café).
insert into geo.airports (id, iata, name, city, country_code, tz, geofence, is_live, source, is_test) values
 ('a0000000-0000-0000-0000-0000000000dd','ZZP','Test','Test','IN','Asia/Kolkata',
  st_multi(st_makeenvelope(37.0,37.0,37.1,37.1,4326))::geography, true, 'test', true);
insert into geo.terminals (id, airport_id, code, name, geofence, source) values
 ('b0000000-0000-0000-0000-0000000000dd','a0000000-0000-0000-0000-0000000000dd','T1','Test terminal',
  st_multi(st_makeenvelope(37.04,37.04,37.06,37.06,4326))::geography, 'test');
insert into geo.zones (id, terminal_id, side, pax_area, code, label) values
 ('c0000000-0000-0000-0000-0000000000d1','b0000000-0000-0000-0000-0000000000dd','airside','domestic','A','Pier A');
insert into partner.partners (id, legal_name, brand_name, kind, billing_email) values
 ('d1000000-0000-4000-8000-0000000000d1','Pk Foods','Pk Café','venue','billing@example.test');
insert into geo.venues (id, zone_id, name, category, landmark, min_age, is_public, partner_id) values
 ('d0000000-0000-0000-0000-0000000000d1','c0000000-0000-0000-0000-0000000000d1','Pk Café','cafe','by gate A1',0,true,'d1000000-0000-4000-8000-0000000000d1'),
 ('d0000000-0000-0000-0000-0000000000d2','c0000000-0000-0000-0000-0000000000d1','Other Café','cafe','by gate A2',0,true,null);
-- Open all day, every day, so the tests don't depend on the time they run.
insert into geo.venue_hours (venue_id, dow, opens, closes)
select v, d, h.o::time, h.c::time from unnest(array['d0000000-0000-0000-0000-0000000000d1','d0000000-0000-0000-0000-0000000000d2']::uuid[]) v,
  generate_series(0, 6) d, (values ('00:00', '12:00'), ('12:00', '00:00')) h(o, c);

alter table auth.users add column if not exists phone text;
insert into auth.users (id, aud, role) values
 ('a1111111-0000-4000-8000-0000000000d1','authenticated','authenticated'),
 ('b2222222-0000-4000-8000-0000000000d2','authenticated','authenticated'),
 ('c3333333-0000-4000-8000-0000000000d3','authenticated','authenticated'),   -- Pk Café cashier
 ('c4444444-0000-4000-8000-0000000000d4','authenticated','authenticated'),   -- Pk manager
 ('c5555555-0000-4000-8000-0000000000d5','authenticated','authenticated');   -- cashier at another outlet only
insert into partner.partner_users values
 ('d1000000-0000-4000-8000-0000000000d1','c3333333-0000-4000-8000-0000000000d3','cashier',null),
 ('d1000000-0000-4000-8000-0000000000d1','c4444444-0000-4000-8000-0000000000d4','manager',null),
 ('d1000000-0000-4000-8000-0000000000d1','c5555555-0000-4000-8000-0000000000d5','cashier','{d0000000-0000-0000-0000-0000000000d2}');
insert into core.accounts (id, state, first_name, birth_date) values
 ('a1111111-0000-4000-8000-0000000000d1','active','Una','1995-01-01'),
 ('b2222222-0000-4000-8000-0000000000d2','active','Vik','1994-01-01');
insert into core.profiles (id, account_id, intent, first_name, gender, show_me) values
 ('a1111111-0000-4000-8000-00000000d0a1','a1111111-0000-4000-8000-0000000000d1','dating','Una','woman','{man}'),
 ('b2222222-0000-4000-8000-00000000d0b1','b2222222-0000-4000-8000-0000000000d2','dating','Vik','man','{woman}');
insert into trip.sessions (account_id, airport_id, terminal_id, zone_id, side, pax_area, live_intents, verified_at, free_until, hard_expires_at)
select id, 'a0000000-0000-0000-0000-0000000000dd', 'b0000000-0000-0000-0000-0000000000dd', 'c0000000-0000-0000-0000-0000000000d1',
       'airside', 'domestic', '{dating}', now(), now() + interval '2 hours', now() + interval '3 hours'
  from core.accounts where id in ('a1111111-0000-4000-8000-0000000000d1','b2222222-0000-4000-8000-0000000000d2');
insert into social.matches (id, account_lo, account_hi, intent, airport_id) values
 ('e0000000-0000-4000-8000-0000000000d1','a1111111-0000-4000-8000-0000000000d1','b2222222-0000-4000-8000-0000000000d2','dating','a0000000-0000-0000-0000-0000000000dd');
insert into social.match_reads (match_id, account_id) values
 ('e0000000-0000-4000-8000-0000000000d1','a1111111-0000-4000-8000-0000000000d1'),
 ('e0000000-0000-4000-8000-0000000000d1','b2222222-0000-4000-8000-0000000000d2');

-- Offers at Pk Café: a meetup offer (15%, up to ₹300, ₹20 fee); a traveller offer with one voucher in
-- all; two featured traveller offers (only one may show as Featured); one that only runs on another
-- weekday; and one that's still a draft.
insert into partner.offers (id, partner_id, scope, title, terms, value_type, value, max_discount, min_spend, valid, fee, state, is_featured, total_cap, hours, created_at) values
 ('f0000000-0000-4000-8000-0000000000d1','d1000000-0000-4000-8000-0000000000d1','meetup_pair','15% off for two','Dine-in, one per meetup','percent',15,300,null,
  tstzrange(now()-interval '1 day', now()+interval '30 days'),'{"type":"flat","inr":20}','live',false,null,null, now()),
 ('f0000000-0000-4000-8000-0000000000d2','d1000000-0000-4000-8000-0000000000d1','traveller','₹100 off','One per traveller','flat',100,null,null,
  tstzrange(now()-interval '1 day', now()+interval '30 days'),'{"type":"flat","inr":10}','live',false,1,null, now()),
 ('f0000000-0000-4000-8000-0000000000d3','d1000000-0000-4000-8000-0000000000d1','traveller','Free cookie','With any drink','freebie',null,null,null,
  tstzrange(now()-interval '1 day', now()+interval '30 days'),'{"type":"flat","inr":5}','live',true,null,null, now() - interval '1 hour'),
 ('f0000000-0000-4000-8000-0000000000d4','d1000000-0000-4000-8000-0000000000d1','traveller','10% off cakes','','percent',10,null,200,
  tstzrange(now()-interval '1 day', now()+interval '30 days'),'{"type":"flat","inr":5}','live',true,null,null, now()),
 ('f0000000-0000-4000-8000-0000000000d5','d1000000-0000-4000-8000-0000000000d1','traveller','Weekday treat','','flat',50,null,null,
  tstzrange(now()-interval '1 day', now()+interval '30 days'),'{"type":"flat","inr":5}','live',false,null,
  jsonb_build_array(jsonb_build_object('dow', jsonb_build_array((extract(dow from now() at time zone 'Asia/Kolkata')::int + 1) % 7), 'from','00:00','to','23:59')), now()),
 ('f0000000-0000-4000-8000-0000000000d6','d1000000-0000-4000-8000-0000000000d1','traveller','Draft','','flat',50,null,null,
  tstzrange(now()-interval '1 day', now()+interval '30 days'),'{"type":"flat","inr":5}','draft',false,null,null, now());
insert into partner.offer_venues select id, 'd0000000-0000-0000-0000-0000000000d1' from partner.offers where id::text like 'f0000000-0000-4000-8000-0000000000d%';

create temp table kv (k text primary key, v text);
grant all on kv to authenticated;

-- ---- what Una sees
set local role authenticated;
set local request.jwt.claims = '{"sub":"a1111111-0000-4000-8000-0000000000d1","role":"authenticated"}';
set local request.jwt.claim.sub = 'a1111111-0000-4000-8000-0000000000d1';
do $$ declare t text[]; begin
  t := array(select title from api.perks());
  if t[1] <> '15% off for two' then raise exception 'FAIL: meetup offer not first: %', t; end if;
  if 'Weekday treat' = any(t) or 'Draft' = any(t) then raise exception 'FAIL: offer outside its hours or not live listed: %', t; end if;
  if cardinality(t) <> 4 then raise exception 'FAIL: % perks', cardinality(t); end if;
  if (select count(*) from api.perks() where featured) <> 1 or not (select featured from api.perks() where title = 'Free cookie') then
    raise exception 'FAIL: featured should be the older offer only'; end if;
  raise notice 'ok: perks list meetup offers first, one featured per zone, only live offers in their hours';
end $$;

-- ---- "Get offer": personal voucher, same one on a second tap, total cap holds for others
do $$ declare a uuid; b uuid; begin
  a := api.claim_offer('f0000000-0000-4000-8000-0000000000d2', 'd0000000-0000-0000-0000-0000000000d1');
  b := api.claim_offer('f0000000-0000-4000-8000-0000000000d2', 'd0000000-0000-0000-0000-0000000000d1');
  if a is distinct from b then raise exception 'FAIL: a second tap made a second voucher'; end if;
  if (api.voucher(a)->>'for_two')::boolean then raise exception 'FAIL: traveller voucher is for two'; end if;
  if (api.voucher(a)->>'ends_at')::timestamptz > now() + interval '2 hours' then raise exception 'FAIL: voucher runs past free time'; end if;
  if (select voucher_id from api.perks() where offer_id = 'f0000000-0000-4000-8000-0000000000d2') is distinct from a then
    raise exception 'FAIL: perks list does not show the voucher'; end if;
  begin
    perform api.claim_offer('f0000000-0000-4000-8000-0000000000d1', 'd0000000-0000-0000-0000-0000000000d1');
    raise exception 'FAIL: claimed a meetup offer';
  exception when others then if sqlerrm <> 'offer_not_found' then raise; end if;
  end;
  insert into kv values ('tv', a);
  raise notice 'ok: get offer gives one personal voucher inside your free time';
end $$;

set local request.jwt.claims = '{"sub":"b2222222-0000-4000-8000-0000000000d2","role":"authenticated"}';
set local request.jwt.claim.sub = 'b2222222-0000-4000-8000-0000000000d2';
do $$ begin
  perform api.claim_offer('f0000000-0000-4000-8000-0000000000d2', 'd0000000-0000-0000-0000-0000000000d1');
  raise exception 'FAIL: claimed past the total cap';
exception when others then if sqlerrm <> 'offer_not_here' then raise; end if; raise notice 'ok: total cap holds';
end $$;
-- Una's voucher lapses (the expiry job hasn't run yet): its place in the cap is free again at once.
reset role;
update partner.vouchers set redeemable = tstzrange(now() - interval '3 hours', now() - interval '1 minute')
 where id = (select v::uuid from kv where k = 'tv');
set local role authenticated;
do $$ declare b uuid; begin
  b := api.claim_offer('f0000000-0000-4000-8000-0000000000d2', 'd0000000-0000-0000-0000-0000000000d1');
  if b is null then raise exception 'FAIL: no voucher after the first lapsed'; end if;
  raise notice 'ok: a lapsed voucher frees its place before the expiry job runs';
end $$;
do $$ begin
  perform api.voucher((select v::uuid from kv where k = 'tv'));
  raise exception 'FAIL: read someone else''s voucher';
exception when others then if sqlerrm <> 'voucher_not_found' then raise; end if; raise notice 'ok: only holders read a voucher';
end $$;

-- ---- a meetup at Pk Café: Vik suggests, Una accepts, both share one voucher
do $$ declare m jsonb; begin
  m := api.propose_meetup('e0000000-0000-4000-8000-0000000000d1', 'd0000000-0000-0000-0000-0000000000d1', now());
  insert into kv values ('mu', m->>'meetup_id');
  if (select offer from api.meetup_options('e0000000-0000-4000-8000-0000000000d1') where name = 'Pk Café') <> '15% off for two'
     or (select offer from api.meetup_options('e0000000-0000-4000-8000-0000000000d1') where name = 'Other Café') is not null then
    raise exception 'FAIL: offer labels on meetup places'; end if;
end $$;
set local request.jwt.claims = '{"sub":"a1111111-0000-4000-8000-0000000000d1","role":"authenticated"}';
set local request.jwt.claim.sub = 'a1111111-0000-4000-8000-0000000000d1';
do $$ declare vid uuid; kj jsonb; begin
  vid := api.accept_meetup((select v::uuid from kv where k = 'mu'), 1);
  if vid is null then raise exception 'FAIL: no voucher for the meetup'; end if;
  if (api.meetup((select v::uuid from kv where k = 'mu'))->'voucher'->>'voucher_id')::uuid <> vid then
    raise exception 'FAIL: meetup does not carry its voucher'; end if;
  if api.voucher(vid)->>'other_name' <> 'Vik' then raise exception 'FAIL: other holder name'; end if;
  kj := api.voucher_key(vid);
  insert into kv values ('mv', vid), ('key', kj->>'key');
  raise notice 'ok: a confirmed meetup at an offer place gives both people one voucher';
end $$;

-- ---- the rotating code
reset role;
do $$ declare vv partner.vouchers; kb bytea := decode((select x.v from kv x where x.k = 'key'), 'hex'); begin
  select * into vv from partner.vouchers where id = (select x.v::uuid from kv x where x.k = 'mv');
  if kb <> partner.display_key(vv) then raise exception 'FAIL: key'; end if;
  if not partner.code_ok(vv, partner.code_at(kb, partner.step_now())) or not partner.code_ok(vv, partner.code_at(kb, partner.step_now() - 1)) then
    raise exception 'FAIL: current code refused'; end if;
  if partner.code_ok(vv, partner.code_at(kb, partner.step_now() - 3)) then raise exception 'FAIL: old code accepted'; end if;
  if partner.code_at(kb, 1) !~ '^[A-HJKMNP-Z2-9]{6}$' then raise exception 'FAIL: code alphabet %', partner.code_at(kb, 1); end if;
  insert into kv values ('code', partner.code_at(kb, partner.step_now()));
  raise notice 'ok: the code changes every 30 s and only the current step (±1) works';
end $$;

-- ---- the counter
set local role authenticated;
set local request.jwt.claims = '{"sub":"c5555555-0000-4000-8000-0000000000d5","role":"authenticated"}';
set local request.jwt.claim.sub = 'c5555555-0000-4000-8000-0000000000d5';
do $$ begin
  perform api.check_voucher((select v from kv where k = 'code'), 'd0000000-0000-0000-0000-0000000000d1');
  raise exception 'FAIL: cashier of another outlet checked a code';
exception when others then if sqlerrm <> 'not_partner_staff' then raise; end if; raise notice 'ok: staff only redeem at their own outlets';
end $$;

set local request.jwt.claims = '{"sub":"c3333333-0000-4000-8000-0000000000d3","role":"authenticated"}';
set local request.jwt.claim.sub = 'c3333333-0000-4000-8000-0000000000d3';
do $$ declare c jsonb; r record; begin
  begin
    perform api.check_voucher('ZZZZZZ', 'd0000000-0000-0000-0000-0000000000d1');
    raise exception 'FAIL: wrong code accepted';
  exception when others then if sqlerrm <> 'code_not_valid' then raise; end if;
  end;
  begin
    perform api.redeem_voucher((select v::uuid from kv where k = 'mv'), 'd0000000-0000-0000-0000-0000000000d1', 600);
    raise exception 'FAIL: redeemed without checking the code';
  exception when others then if sqlerrm <> 'check_again' then raise; end if;
  end;
  c := api.check_voucher(lower((select v from kv where k = 'code')), 'd0000000-0000-0000-0000-0000000000d1');
  if (c->>'voucher_id')::uuid <> (select v::uuid from kv where k = 'mv') or c->>'title' <> '15% off for two' then
    raise exception 'FAIL: typed code found %', c; end if;
  begin
    perform api.redeem_voucher((c->>'voucher_id')::uuid, 'd0000000-0000-0000-0000-0000000000d1', null);
    raise exception 'FAIL: percent offer redeemed without a bill';
  exception when others then if sqlerrm <> 'bill_needed' then raise; end if;
  end;
  if (api.preview_redemption((c->>'voucher_id')::uuid, 'd0000000-0000-0000-0000-0000000000d1', 600)->>'discount')::numeric <> 90 then
    raise exception 'FAIL: preview differs from the redemption'; end if;
  select * into r from api.redeem_voucher((c->>'voucher_id')::uuid, 'd0000000-0000-0000-0000-0000000000d1', 600);
  if r.discount <> 90 or r.pays <> 510 then raise exception 'FAIL: % off, pays %', r.discount, r.pays; end if;
  insert into kv values ('red', r.redemption_id);
  begin
    perform api.check_voucher('HOP1:' || (c->>'voucher_id') || ':' || (select v from kv where k = 'code'), 'd0000000-0000-0000-0000-0000000000d1');
    raise exception 'FAIL: redeemed twice';
  exception when others then if sqlerrm <> 'voucher_redeemed' then raise; end if;
  end;
  if (select count(*) from api.counter_today('d0000000-0000-0000-0000-0000000000d1') where not voided and can_void) <> 1 then
    raise exception 'FAIL: counter list'; end if;
  raise notice 'ok: check then confirm: ₹90 off a ₹600 bill, once only';
end $$;

reset role;
do $$ begin
  if (select sum(amount) from finance.ledger where partner_id = 'd1000000-0000-4000-8000-0000000000d1') <> 20 then raise exception 'FAIL: fee'; end if;
  if (select count(*) from ops.notifications where kind = 'perk' and title = '₹90 off at Pk Café'
        and ref = (select v from kv where k = 'mv')) <> 2 then raise exception 'FAIL: receipt in both inboxes'; end if;
  raise notice 'ok: the fee is on the ledger and both people get a receipt';
end $$;

-- ---- voiding: the manager, within 10 minutes, with a reason
set local role authenticated;
set local request.jwt.claims = '{"sub":"c4444444-0000-4000-8000-0000000000d4","role":"authenticated"}';
set local request.jwt.claim.sub = 'c4444444-0000-4000-8000-0000000000d4';
do $$ begin
  begin
    perform api.void_redemption((select v::uuid from kv where k = 'red'), ' ');
    raise exception 'FAIL: void without a reason';
  exception when others then if sqlerrm <> 'reason_needed' then raise; end if;
  end;
  perform api.void_redemption((select v::uuid from kv where k = 'red'), 'Wrong bill');
end $$;
reset role;
do $$ begin
  if (select sum(amount) from finance.ledger where partner_id = 'd1000000-0000-4000-8000-0000000000d1') <> 0 then raise exception 'FAIL: ledger not reversed'; end if;
  if (select state from partner.vouchers where id = (select v::uuid from kv where k = 'mv')) <> 'issued' then raise exception 'FAIL: voucher not back'; end if;
  if exists (select 1 from ops.notifications where kind = 'perk') then raise exception 'FAIL: receipt kept'; end if;
  raise notice 'ok: a void reverses the fee, frees the voucher and takes the receipt back';
end $$;

-- Redeem again, then try to void it 11 minutes later.
set local role authenticated;
set local request.jwt.claims = '{"sub":"c3333333-0000-4000-8000-0000000000d3","role":"authenticated"}';
set local request.jwt.claim.sub = 'c3333333-0000-4000-8000-0000000000d3';
do $$ declare c jsonb; begin
  c := api.check_voucher((select v from kv where k = 'code'), 'd0000000-0000-0000-0000-0000000000d1');
  update kv set v = (select redemption_id from api.redeem_voucher((c->>'voucher_id')::uuid, 'd0000000-0000-0000-0000-0000000000d1', 1000)) where k = 'red';
end $$;
reset role;
update partner.redemptions set created_at = now() - interval '11 minutes' where id = (select v::uuid from kv where k = 'red');
do $$ begin
  if (select discount_amount from partner.redemptions where id = (select v::uuid from kv where k = 'red')) <> 150 then
    raise exception 'FAIL: 15%% of ₹1000'; end if;
end $$;
set local role authenticated;
do $$ begin
  perform api.void_redemption((select v::uuid from kv where k = 'red'), 'late');
  raise exception 'FAIL: voided after 10 minutes';
exception when others then if sqlerrm <> 'too_late' then raise; end if; raise notice 'ok: no void after 10 minutes';
end $$;

-- ---- minimum spend, and a cancelled meetup voids its voucher
reset role;
do $$ declare v uuid; begin
  select partner.issue(o, 'd0000000-0000-0000-0000-0000000000d1', null, array['a1111111-0000-4000-8000-0000000000d1'::uuid],
                       tstzrange(now() - interval '1 minute', now() + interval '1 hour')) into v
    from partner.offers o where o.id = 'f0000000-0000-4000-8000-0000000000d4';
  insert into kv values ('cake', v), ('cakecode', (select partner.code_at(partner.display_key(x), partner.step_now()) from partner.vouchers x where x.id = v));
end $$;
set local role authenticated;
do $$ declare c jsonb; begin
  c := api.check_voucher((select v from kv where k = 'cakecode'), 'd0000000-0000-0000-0000-0000000000d1');
  perform api.redeem_voucher((c->>'voucher_id')::uuid, 'd0000000-0000-0000-0000-0000000000d1', 150);
  raise exception 'FAIL: below the minimum spend';
exception when others then if sqlerrm <> 'below_min_spend' then raise; end if; raise notice 'ok: minimum spend holds';
end $$;

-- ---- clients can't call the internals
do $$ begin
  perform partner.issue(o, null, null, '{}', tstzrange(now(), now())) from partner.offers o limit 1;
  raise exception 'FAIL: client issued a voucher';
exception when insufficient_privilege then raise notice 'ok: voucher internals are closed to clients';
end $$;

rollback;
