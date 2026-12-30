-- Staff console (migration 0014): who may call, the queue, a case, decisions, and the audit.
\set ON_ERROR_STOP 1
set search_path = public, extensions;
begin;

alter table auth.users add column if not exists phone text;
alter table auth.users add column if not exists email text;
-- Mo is a moderator, Sue is support only, Rae reports Tom.
insert into auth.users (id, aud, role, email, phone) values
 ('5a000000-0000-4000-8000-000000000001','authenticated','authenticated','mo@hopover.test', null),
 ('5a000000-0000-4000-8000-000000000002','authenticated','authenticated','sue@hopover.test', null),
 ('5a000000-0000-4000-8000-000000000003','authenticated','authenticated', null, '919000000301'),
 ('5a000000-0000-4000-8000-000000000004','authenticated','authenticated', null, '919000000302');
insert into ops.staff (user_id, roles) values
 ('5a000000-0000-4000-8000-000000000001','{moderator}'), ('5a000000-0000-4000-8000-000000000002','{support}');
insert into core.accounts (id, state, first_name, birth_date) values
 ('5a000000-0000-4000-8000-000000000003','active','Rae','1995-01-01'),
 ('5a000000-0000-4000-8000-000000000004','active','Tom','1994-01-01');
insert into core.profiles (id, account_id, intent, first_name, gender, show_me) values
 ('5a000000-0000-4000-8000-0000000000a3','5a000000-0000-4000-8000-000000000003','dating','Rae','woman','{man}'),
 ('5a000000-0000-4000-8000-0000000000a4','5a000000-0000-4000-8000-000000000004','dating','Tom','man','{woman}');
insert into core.profile_media (id, profile_id, storage_key, position, state) values
 ('5a000000-0000-4000-8000-0000000000b4','5a000000-0000-4000-8000-0000000000a4','5a000000-0000-4000-8000-000000000004/t0.jpg',0,'approved');
insert into core.profile_prompts (profile_id, prompt_id, answer, position)
select '5a000000-0000-4000-8000-0000000000a4', min(id), 'Ask me anything', 0 from core.prompt_catalogue;
insert into social.matches (id, account_lo, account_hi, intent) values
 ('5a000000-0000-4000-8000-0000000000c1','5a000000-0000-4000-8000-000000000003','5a000000-0000-4000-8000-000000000004','dating');
insert into social.messages (match_id, seq, sender_id, client_id, kind, body) values
 ('5a000000-0000-4000-8000-0000000000c1', 1, '5a000000-0000-4000-8000-000000000004', gen_random_uuid(), 'text', 'Which hotel are you at tonight?');
update social.matches set last_seq = 1 where id = '5a000000-0000-4000-8000-0000000000c1';

-- Rae reports Tom (as a traveller)
set local role authenticated;
set local request.jwt.claims = '{"sub":"5a000000-0000-4000-8000-000000000003","role":"authenticated"}';
set local request.jwt.claim.sub = '5a000000-0000-4000-8000-000000000003';
select api.report('5a000000-0000-4000-8000-0000000000a4', 'inappropriate_messages', 'He would not stop asking.');

-- ---- who may call
do $$ begin
  perform staff.overview(); raise exception 'FAIL: a traveller read the overview';
exception when others then if sqlerrm <> 'not_staff' then raise; end if; raise notice 'ok: travellers can''t use the console';
end $$;

set local request.jwt.claims = '{"sub":"5a000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}';
set local request.jwt.claim.sub = '5a000000-0000-4000-8000-000000000001';
do $$ begin
  if (staff.me()->>'mfa')::boolean then raise exception 'FAIL: mfa reported before the second factor'; end if;
  perform staff.cases(); raise exception 'FAIL: cases without the second factor';
exception when others then if sqlerrm <> 'mfa_required' then raise; end if; raise notice 'ok: the second factor is required (me still answers)';
end $$;

set local request.jwt.claims = '{"sub":"5a000000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal2"}';
set local request.jwt.claim.sub = '5a000000-0000-4000-8000-000000000002';
do $$ begin
  perform staff.overview();      -- any staff role
  perform staff.cases(); raise exception 'FAIL: support worked the moderation queue';
exception when others then if sqlerrm <> 'not_staff' then raise; end if; raise notice 'ok: roles limit what staff can do';
end $$;

-- ---- the moderator works it
set local request.jwt.claims = '{"sub":"5a000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2"}';
set local request.jwt.claim.sub = '5a000000-0000-4000-8000-000000000001';
do $$ declare r record; c jsonb; keys text[]; begin
  select * into r from staff.cases('open') limit 1;
  if r.ref <> '#' || upper(left(md5('5a000000-0000-4000-8000-000000000004'), 4)) or r.priority <> 1 or r.reason <> 'inappropriate_messages' or r.reports <> 1 or r.owner is not null then
    raise exception 'FAIL: queue row %', row_to_json(r); end if;
  if not exists (select 1 from staff.cases('open', lower(r.ref))) then raise exception 'FAIL: search by short ref'; end if;
  perform staff.take_case(r.case_id);
  if (select owner from staff.cases('mine') limit 1) <> 'mo' then raise exception 'FAIL: not in Mine'; end if;
  c := staff.case(r.case_id);
  if c->'reports'->0->'messages'->0->>'body' <> 'Which hotel are you at tonight?' or (c->'reports'->0->>'photo_count')::int <> 1 then
    raise exception 'FAIL: evidence %', c->'reports'; end if;
  if c::text like '%Rae%' or c::text like '%5a000000-0000-4000-8000-000000000003%' or c::text like '%t0.jpg%' then
    raise exception 'FAIL: case names the reporter or shows photo keys'; end if;
  keys := staff.case_photos(r.case_id);
  if keys <> array['5a000000-0000-4000-8000-000000000004/t0.jpg'] then raise exception 'FAIL: photo keys %', keys; end if;
  if not core.staff_may_read_photo('5a000000-0000-4000-8000-000000000004/t0.jpg') then raise exception 'FAIL: storage would refuse'; end if;
  if core.staff_may_read_photo('someone/else.jpg') then raise exception 'FAIL: other photos readable'; end if;
  begin perform staff.decide(r.case_id, 'suspend', 'no'); raise exception 'FAIL: decision without a reason';
  exception when others then if sqlerrm <> 'reason_required' then raise; end if; end;
  perform staff.decide(r.case_id, 'suspend', 'Persistent unwanted messages after being told to stop.');
  perform set_config('hop.case', r.case_id::text, true);
  raise notice 'ok: queue, take, evidence without the reporter, logged photo reveal, reasoned decision';
end $$;

reset role;
do $$ declare cid uuid := current_setting('hop.case')::uuid; begin
  if (select state from core.accounts where id = '5a000000-0000-4000-8000-000000000004') <> 'suspended' then raise exception 'FAIL: not suspended'; end if;
  if (select state from safety.cases where id = cid) <> 'actioned' then raise exception 'FAIL: case state'; end if;
  if not exists (select 1 from safety.actions where case_id = cid and kind = 'suspend' and until > now() + interval '6 days') then raise exception 'FAIL: action row'; end if;
  if (select count(*) from ops.audit_events where target = 'case:' || cid and action in ('case_taken','case_viewed','evidence_photos_viewed','case_suspend')) <> 4 then
    raise exception 'FAIL: audit trail has % rows', (select count(*) from ops.audit_events where target = 'case:' || cid); end if;
  if not exists (select 1 from ops.outbox where topic = 'push.report_outcome') then raise exception 'FAIL: reporter not told'; end if;
  if core.lift_suspensions() <> 0 then raise exception 'FAIL: suspension lifted early'; end if;
  update safety.actions set until = now() - interval '1 minute' where case_id = cid;
  perform core.lift_suspensions();
  if (select state from core.accounts where id = '5a000000-0000-4000-8000-000000000004') <> 'active' then
    raise exception 'FAIL: suspension did not end'; end if;
  raise notice 'ok: suspension, case, action, audit and reporter notice line up; it ends after 7 days';
end $$;

-- The reporter sees the outcome
set local role authenticated;
set local request.jwt.claims = '{"sub":"5a000000-0000-4000-8000-000000000003","role":"authenticated"}';
set local request.jwt.claim.sub = '5a000000-0000-4000-8000-000000000003';
do $$ begin
  if (select status from api.my_reports() limit 1) <> 'action_taken' then raise exception 'FAIL: reporter status'; end if;
  raise notice 'ok: the reporter''s list shows action taken';
end $$;

-- ---- a second report: hide content, then a ban
select api.report('5a000000-0000-4000-8000-0000000000a4', 'fake_profile', 'Not him in the photos.');
set local request.jwt.claims = '{"sub":"5a000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2"}';
set local request.jwt.claim.sub = '5a000000-0000-4000-8000-000000000001';
do $$ declare cid uuid; begin
  select case_id into cid from staff.cases('open') limit 1;
  if (select reports from staff.cases('open') limit 1) <> 2 then raise exception 'FAIL: report count over 30 days'; end if;
  perform staff.decide(cid, 'hide_content', 'Photos are of someone else.');
  begin perform staff.decide(cid, 'ban', 'again'); raise exception 'FAIL: decided a closed case';
  exception when others then if sqlerrm <> 'case_closed' then raise; end if; end;
  raise notice 'ok: hide content closes the case; a closed case can''t be decided again';
end $$;
reset role;
do $$ begin
  if (select is_visible from core.profiles where id = '5a000000-0000-4000-8000-0000000000a4') then raise exception 'FAIL: emptied profile still visible'; end if;
  if exists (select 1 from core.profile_media where profile_id = '5a000000-0000-4000-8000-0000000000a4' and state in ('approved','pending_review')) then
    raise exception 'FAIL: photo still shown'; end if;
  if exists (select 1 from core.profile_prompts where profile_id = '5a000000-0000-4000-8000-0000000000a4') then raise exception 'FAIL: prompt still shown'; end if;
  if (select count(*) from safety.removed_content where subject_ref = '5a000000-0000-4000-8000-000000000004') <> 2 then raise exception 'FAIL: removed content not kept'; end if;
  raise notice 'ok: hidden photos and prompts are kept as removed content';
end $$;

-- ban
set local role authenticated;
set local request.jwt.claims = '{"sub":"5a000000-0000-4000-8000-000000000003","role":"authenticated"}';
set local request.jwt.claim.sub = '5a000000-0000-4000-8000-000000000003';
select api.report('5a000000-0000-4000-8000-0000000000a4', 'unsafe', 'Followed me.');
set local request.jwt.claims = '{"sub":"5a000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2"}';
set local request.jwt.claim.sub = '5a000000-0000-4000-8000-000000000001';
do $$ declare cid uuid; begin
  select case_id into cid from staff.cases('open') limit 1;
  perform staff.decide(cid, 'ban', 'Followed a traveller after a meetup. Policy 3.2.', false);
end $$;
reset role;
do $$ begin
  if (select state from core.accounts where id = '5a000000-0000-4000-8000-000000000004') <> 'banned' then raise exception 'FAIL: not banned'; end if;
  if not exists (select 1 from safety.ban_list where phone_hash = core.phone_hash('5a000000-0000-4000-8000-000000000004')) then raise exception 'FAIL: phone not banned'; end if;
  if (select state from social.matches where id = '5a000000-0000-4000-8000-0000000000c1') <> 'closed' then raise exception 'FAIL: match open'; end if;
  raise notice 'ok: a ban closes the account, its matches and its phone';
end $$;

-- ---- dismiss lifts a hold
update core.accounts set state = 'active', safety_hold_at = now() where id = '5a000000-0000-4000-8000-000000000004';
set local role authenticated;
set local request.jwt.claims = '{"sub":"5a000000-0000-4000-8000-000000000003","role":"authenticated"}';
set local request.jwt.claim.sub = '5a000000-0000-4000-8000-000000000003';
select api.report('5a000000-0000-4000-8000-0000000000a4', 'other', 'Not sure.');
set local request.jwt.claims = '{"sub":"5a000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2"}';
set local request.jwt.claim.sub = '5a000000-0000-4000-8000-000000000001';
do $$ declare cid uuid; begin
  select case_id into cid from staff.cases('open') limit 1;
  perform staff.dismiss(cid, 'Nothing against the rules.');
  if not exists (select 1 from staff.cases('closed') where case_id = cid and state = 'dismissed') then raise exception 'FAIL: not in Closed'; end if;
end $$;
reset role;
do $$ begin
  if (select safety_hold_at from core.accounts where id = '5a000000-0000-4000-8000-000000000004') is not null then raise exception 'FAIL: hold kept'; end if;
  raise notice 'ok: dismissing closes the case and lifts the hold';
end $$;

-- ---- airport scope: a moderator scoped to another airport sees none of this
insert into geo.airports (id, iata, name, city, country_code, tz, geofence, is_live, source, is_test) values
 ('a0000000-0000-0000-0000-0000000000f9','ZZR','Test','Test','IN','Asia/Kolkata', st_multi(st_makeenvelope(36.0,36.0,36.1,36.1,4326))::geography, true, 'test', true),
 ('a0000000-0000-0000-0000-0000000000fa','ZZW','Test','Test','IN','Asia/Kolkata', st_multi(st_makeenvelope(37.0,37.0,37.1,37.1,4326))::geography, true, 'test', true);
insert into geo.terminals (id, airport_id, code, name, geofence, source) values
 ('b0000000-0000-0000-0000-0000000000f9','a0000000-0000-0000-0000-0000000000f9','T1','T', st_multi(st_makeenvelope(36.04,36.04,36.06,36.06,4326))::geography, 'test');
insert into geo.zones (id, terminal_id, side, pax_area, code, label) values
 ('c0000000-0000-0000-0000-0000000000f9','b0000000-0000-0000-0000-0000000000f9','airside','domestic','A','Pier A');
insert into trip.sessions (account_id, airport_id, terminal_id, zone_id, side, pax_area, live_intents, verified_at, free_until, hard_expires_at, state)
values ('5a000000-0000-4000-8000-000000000004','a0000000-0000-0000-0000-0000000000f9','b0000000-0000-0000-0000-0000000000f9',
        'c0000000-0000-0000-0000-0000000000f9','airside','domestic','{dating}', now(), now() + interval '1 hour', now() + interval '2 hours', 'ended');
update ops.staff set airports = '{a0000000-0000-0000-0000-0000000000fa}' where user_id = '5a000000-0000-4000-8000-000000000001';
select set_config('hop.case', (select id::text from safety.cases limit 1), true);
set local role authenticated;
set local request.jwt.claims = '{"sub":"5a000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2"}';
set local request.jwt.claim.sub = '5a000000-0000-4000-8000-000000000001';
do $$ declare cid uuid; begin
  if exists (select 1 from staff.cases('closed')) then raise exception 'FAIL: out-of-scope cases listed'; end if;
  cid := current_setting('hop.case')::uuid;
  perform staff.case(cid); raise exception 'FAIL: out-of-scope case opened';
exception when others then if sqlerrm <> 'no_case' then raise; end if; raise notice 'ok: staff only see cases at their airports';
end $$;
reset role;
update ops.staff set airports = null where user_id = '5a000000-0000-4000-8000-000000000001';

-- ---- a banned phone can't sign up again
delete from core.accounts where id = '5a000000-0000-4000-8000-000000000004';
set local role authenticated;
set local request.jwt.claims = '{"sub":"5a000000-0000-4000-8000-000000000004","role":"authenticated"}';
set local request.jwt.claim.sub = '5a000000-0000-4000-8000-000000000004';
do $$ begin
  perform api.start_account('Tom', date '1994-01-01'); raise exception 'FAIL: banned phone signed up';
exception when others then if sqlerrm <> 'banned' then raise; end if; raise notice 'ok: a banned phone can''t start a new account';
end $$;
reset role;

do $$ begin
  set local role anon;
  perform staff.me();
  raise exception 'FAIL: anon reached staff';
exception when insufficient_privilege then raise notice 'ok: anon can''t reach staff functions';
end $$;

rollback;
