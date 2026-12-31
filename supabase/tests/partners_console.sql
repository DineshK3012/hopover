-- Partners, offers and counter staff in the staff console (migration 0019).
\set ON_ERROR_STOP 1
set search_path = public, extensions;
begin;

insert into geo.airports (id, iata, name, city, country_code, tz, geofence, is_live, source, is_test) values
 ('a0000000-0000-0000-0000-0000000000ee','ZZQ','Test','Test','IN','Asia/Kolkata',
  st_multi(st_makeenvelope(38.0,38.0,38.1,38.1,4326))::geography, true, 'test', true);
insert into geo.terminals (id, airport_id, code, name, geofence, source) values
 ('b0000000-0000-0000-0000-0000000000ee','a0000000-0000-0000-0000-0000000000ee','T1','Test terminal',
  st_multi(st_makeenvelope(38.04,38.04,38.06,38.06,4326))::geography, 'test');
insert into geo.zones (id, terminal_id, side, pax_area, code, label) values
 ('c0000000-0000-0000-0000-0000000000e1','b0000000-0000-0000-0000-0000000000ee','airside','domestic','A','Pier A');
insert into geo.venues (id, zone_id, name, category) values
 ('d0000000-0000-0000-0000-0000000000e1','c0000000-0000-0000-0000-0000000000e1','Qa Café','cafe'),
 ('d0000000-0000-0000-0000-0000000000e2','c0000000-0000-0000-0000-0000000000e1','Qa Books','retail');

alter table auth.users add column if not exists phone text;
insert into auth.users (id, aud, role, email) values
 ('6c000000-0000-4000-8000-000000000001','authenticated','authenticated','pm@hopover.test'),
 ('6c000000-0000-4000-8000-000000000002','authenticated','authenticated','mod@hopover.test'),
 ('6c000000-0000-4000-8000-000000000003','authenticated','authenticated','till@cafe.test');
insert into ops.staff (user_id, roles) values
 ('6c000000-0000-4000-8000-000000000001','{partner_manager}'),
 ('6c000000-0000-4000-8000-000000000002','{moderator}');
create temp table kv (k text primary key, v text);
grant all on kv to authenticated;

set local role authenticated;
-- A moderator can't manage partners.
set local request.jwt.claims = '{"sub":"6c000000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal2"}';
set local request.jwt.claim.sub = '6c000000-0000-4000-8000-000000000002';
do $$ begin
  perform staff.partners();
  raise exception 'FAIL: moderator read partners';
exception when others then if sqlerrm <> 'not_staff' then raise; end if; raise notice 'ok: only partner managers manage partners';
end $$;

set local request.jwt.claims = '{"sub":"6c000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2"}';
set local request.jwt.claim.sub = '6c000000-0000-4000-8000-000000000001';
do $$ declare pid uuid; begin
  begin
    perform staff.save_partner('{"brand_name":"Q","legal_name":"Qa Foods","billing_email":"x"}');
    raise exception 'FAIL: bad partner saved';
  exception when others then if sqlerrm <> 'bad_partner_name' then raise; end if;
  end;
  pid := staff.save_partner('{"brand_name":"Qa Café","legal_name":"Qa Foods Pvt Ltd","billing_email":"billing@qa.test","per_redemption_inr":"20"}');
  perform staff.set_partner_venue(pid, 'd0000000-0000-0000-0000-0000000000e1', true);
  if (select count(*) from jsonb_array_elements((select p->'venue_ids' from jsonb_array_elements(staff.partners()->'partners') p where p->>'id' = pid::text))) <> 1 then
    raise exception 'FAIL: venue not linked'; end if;
  insert into kv values ('p', pid);
  raise notice 'ok: a partner is saved and its venue linked';
end $$;

-- Counter staff: someone who has signed in before gets the role at once; anyone else on first sign-in.
do $$ begin
  perform staff.invite_partner_user((select v::uuid from kv where k = 'p'), 'till@cafe.test', 'cashier', '{d0000000-0000-0000-0000-0000000000e1}');
  perform staff.invite_partner_user((select v::uuid from kv where k = 'p'), 'New@Cafe.test', 'manager', null);
  begin
    perform staff.invite_partner_user((select v::uuid from kv where k = 'p'), 'x@cafe.test', 'cashier', '{d0000000-0000-0000-0000-0000000000e2}');
    raise exception 'FAIL: invited to an outlet the partner does not have';
  exception when others then if sqlerrm <> 'bad_outlets' then raise; end if;
  end;
  begin
    perform staff.invite_partner_user((select v::uuid from kv where k = 'p'), 'mod@hopover.test', 'cashier', null);
    raise exception 'FAIL: invited a staff member as counter staff';
  exception when others then if sqlerrm <> 'staff_email' then raise; end if;
  end;
end $$;
reset role;
do $$ begin
  if not exists (select 1 from partner.partner_users where user_id = '6c000000-0000-4000-8000-000000000003' and role = 'cashier') then
    raise exception 'FAIL: existing user not added'; end if;
  if not exists (select 1 from partner.invites where email = 'new@cafe.test') then raise exception 'FAIL: invite not kept'; end if;
end $$;
insert into auth.users (id, aud, role, email) values ('6c000000-0000-4000-8000-000000000004','authenticated','authenticated','new@cafe.test');
set local role authenticated;
set local request.jwt.claims = '{"sub":"6c000000-0000-4000-8000-000000000004","role":"authenticated"}';
set local request.jwt.claim.sub = '6c000000-0000-4000-8000-000000000004';
do $$ begin
  if api.counter_claim() <> 1 then raise exception 'FAIL: invite not claimed'; end if;
  if (select count(*) from api.counter_outlets()) <> 1 then raise exception 'FAIL: claimed manager sees % outlets', (select count(*) from api.counter_outlets()); end if;
  raise notice 'ok: counter staff are invited by email and claim it on first sign-in';
end $$;

-- ---- an offer through review
set local request.jwt.claims = '{"sub":"6c000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2"}';
set local request.jwt.claim.sub = '6c000000-0000-4000-8000-000000000001';
do $$ declare oid uuid; o jsonb; begin
  begin
    perform staff.save_offer(jsonb_build_object('partner_id', (select v from kv where k = 'p'), 'scope', 'meetup_pair', 'title', 'Chai for two',
      'terms', 'Dine-in', 'value_type', 'fixed_price', 'value', 149, 'valid_from', now(), 'valid_to', now() + interval '30 days',
      'venue_ids', jsonb_build_array('d0000000-0000-0000-0000-0000000000e2')));
    raise exception 'FAIL: offer at a venue that is not the partner''s';
  exception when others then if sqlerrm <> 'bad_outlets' then raise; end if;
  end;
  oid := staff.save_offer(jsonb_build_object('partner_id', (select v from kv where k = 'p'), 'scope', 'meetup_pair', 'title', 'Chai for two ₹149',
    'terms', 'Two masala chais. Perfect for a first date before your flight.', 'value_type', 'fixed_price', 'value', 149,
    'valid_from', now(), 'valid_to', now() + interval '30 days', 'daily_cap', 30,
    'hours', jsonb_build_array(jsonb_build_object('dow', jsonb_build_array(1,2,3,4,5), 'from', '17:00', 'to', '21:00')),
    'venue_ids', jsonb_build_array('d0000000-0000-0000-0000-0000000000e1')));
  o := staff.offer(oid);
  if o->>'state' <> 'draft' or (o->'checks'->0->>'ok')::boolean or o->'checks'->0->>'text' not like '%first date%' then
    raise exception 'FAIL: wording check %', o->'checks'->0; end if;
  if not (o->'checks'->2->>'ok')::boolean then raise exception 'FAIL: fee should match the rate card: %', o->'checks'->2; end if;
  begin
    perform staff.offer_action(oid, 'approve');
    raise exception 'FAIL: approved a draft';
  exception when others then if sqlerrm <> 'bad_step' then raise; end if;
  end;
  perform staff.offer_action(oid, 'submit');
  begin
    perform staff.offer_action(oid, 'changes', '');
    raise exception 'FAIL: asked for changes without a note';
  exception when others then if sqlerrm <> 'note_required' then raise; end if;
  end;
  perform staff.offer_action(oid, 'changes', 'Please drop the first-date line.');
  if (staff.offer(oid)->>'state') <> 'draft' or staff.offer(oid)->>'review_note' <> 'Please drop the first-date line.' then raise exception 'FAIL: changes'; end if;
  perform staff.save_offer(jsonb_set(staff.offer(oid), '{terms}', '"Two masala chais and a shared bun. Dine-in, one per meetup."'));
  if not (staff.offer(oid)->'checks'->0->>'ok')::boolean then raise exception 'FAIL: wording still flagged'; end if;
  perform staff.offer_action(oid, 'submit');
  perform staff.offer_action(oid, 'approve', 'Looks good');
  if (staff.offer(oid)->>'state') <> 'live' or not exists (select 1 from staff.offers('live') x where x->>'id' = oid::text) then raise exception 'FAIL: not live'; end if;
  insert into kv values ('o', oid);
  raise notice 'ok: an offer goes draft → review → changes → review → live, with the checks and notes';
end $$;

-- A live offer is locked; pausing it and editing makes a new version.
do $$ declare oid uuid := (select v::uuid from kv where k = 'o'); begin
  begin
    perform staff.save_offer(staff.offer(oid));
    raise exception 'FAIL: edited a live offer';
  exception when others then if sqlerrm <> 'offer_locked' then raise; end if;
  end;
  perform staff.offer_action(oid, 'pause');
  perform staff.save_offer(staff.offer(oid));
  if (staff.offer(oid)->>'version')::int <> 2 or staff.offer(oid)->>'state' <> 'draft' then raise exception 'FAIL: new version'; end if;
  raise notice 'ok: a live offer is locked; edited after a pause, it is a new version back in draft';
end $$;

-- Unlinking the offer's only place ends it: it couldn't be used anywhere.
do $$ declare oid uuid := (select v::uuid from kv where k = 'o'); begin
  perform staff.set_partner_venue((select v::uuid from kv where k = 'p'), 'd0000000-0000-0000-0000-0000000000e1', false);
  if staff.offer(oid)->>'state' <> 'ended' then raise exception 'FAIL: offer with no places is %', staff.offer(oid)->>'state'; end if;
  raise notice 'ok: unlinking an offer''s last place ends the offer';
end $$;

reset role;
do $$ begin
  if (select count(*) from ops.audit_events where actor = 'staff:6c000000-0000-4000-8000-000000000001' and action like 'offer_%') < 8 then
    raise exception 'FAIL: offer actions not audited'; end if;
  raise notice 'ok: every partner and offer change is audited';
end $$;

rollback;
