-- Staff console part 2 (migration 0015): support lookup, complaints, places editor.
\set ON_ERROR_STOP 1
set search_path = public, extensions;
begin;

alter table auth.users add column if not exists phone text;
alter table auth.users add column if not exists email text;
insert into auth.users (id, aud, role, email, phone) values
 ('6b000000-0000-4000-8000-000000000001','authenticated','authenticated','sue@hopover.test', null),
 ('6b000000-0000-4000-8000-000000000002','authenticated','authenticated','ops@hopover.test', null),
 ('6b000000-0000-4000-8000-000000000003','authenticated','authenticated', null, '919000000401');
insert into ops.staff (user_id, roles) values
 ('6b000000-0000-4000-8000-000000000001','{support}'), ('6b000000-0000-4000-8000-000000000002','{operations}');
insert into core.accounts (id, state, first_name, birth_date) values ('6b000000-0000-4000-8000-000000000003','active','Ira','1996-01-01');
insert into geo.airports (id, iata, name, city, country_code, tz, geofence, is_live, source, is_test) values
 ('a0000000-0000-0000-0000-0000000000ab','ZZV','Test','Test','IN','Asia/Kolkata', st_multi(st_makeenvelope(38.0,38.0,38.1,38.1,4326))::geography, true, 'test', true);
insert into geo.terminals (id, airport_id, code, name, geofence, source) values
 ('b0000000-0000-0000-0000-0000000000ab','a0000000-0000-0000-0000-0000000000ab','T1','T', st_multi(st_makeenvelope(38.04,38.04,38.06,38.06,4326))::geography, 'test');
insert into geo.zones (id, terminal_id, side, pax_area, code, label) values
 ('c0000000-0000-0000-0000-0000000000ab','b0000000-0000-0000-0000-0000000000ab','airside','domestic','A','Pier A');

-- ---- support lookup
set local role authenticated;
set local request.jwt.claims = '{"sub":"6b000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2"}';
set local request.jwt.claim.sub = '6b000000-0000-4000-8000-000000000001';
do $$ declare r record; a jsonb; begin
  begin perform staff.lookup('Ira'); raise exception 'FAIL: lookup by name';
  exception when others then if sqlerrm <> 'lookup_too_short' then raise; end if; end;
  select * into r from staff.lookup('90000 00401');      -- typed without +91
  if r.first_name <> 'Ira' or r.phone <> '+91 ••••• ••401' then raise exception 'FAIL: lookup by phone %', row_to_json(r); end if;
  if not exists (select 1 from staff.lookup(r.ref)) then raise exception 'FAIL: lookup by short ref'; end if;
  a := staff.account(r.account_id);
  if a->>'state' <> 'active' or a::text like '%919000000401%' then raise exception 'FAIL: account %', a; end if;
  raise notice 'ok: support finds an account by full phone or short ref, never by name, and sees the phone masked';
end $$;

-- ---- complaints
set local request.jwt.claims = '{"sub":"6b000000-0000-4000-8000-000000000003","role":"authenticated"}';
set local request.jwt.claim.sub = '6b000000-0000-4000-8000-000000000003';
select api.file_grievance('intimate_or_impersonation', 'Someone is using my photos on a profile.', 'ira@example.test');
select api.file_grievance('other', 'The app showed me the wrong airport once.', 'ira@example.test');
set local request.jwt.claims = '{"sub":"6b000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2"}';
set local request.jwt.claim.sub = '6b000000-0000-4000-8000-000000000001';
do $$ declare r record; g jsonb; begin
  select * into r from staff.grievances('open') limit 1;
  if r.kind <> 'intimate_or_impersonation' or r.act_by > now() + interval '2 hours 1 minute' then raise exception 'FAIL: most urgent first %', row_to_json(r); end if;
  g := staff.grievance(r.id);
  if g->>'contact' <> 'ira@example.test' then raise exception 'FAIL: contact'; end if;
  perform staff.acknowledge_grievance(r.id);
  begin perform staff.resolve_grievance(r.id, 'ok'); raise exception 'FAIL: resolved without an outcome';
  exception when others then if sqlerrm <> 'outcome_required' then raise; end if; end;
  perform staff.resolve_grievance(r.id, 'Removed the profile and banned the account.');
  if (select count(*) from staff.grievances('open')) <> 1 or (select count(*) from staff.grievances('resolved')) <> 1 then raise exception 'FAIL: tabs'; end if;
  if jsonb_array_length(staff.grievance(r.id)->'trail') <> 2 then raise exception 'FAIL: grievance trail'; end if;
  raise notice 'ok: complaints sort by deadline, acknowledge, resolve with an outcome, keep a trail';
end $$;

-- ---- places: support can't edit, operations can
do $$ begin
  perform staff.places(); raise exception 'FAIL: support opened the places editor';
exception when others then if sqlerrm <> 'not_staff' then raise; end if; raise notice 'ok: the places editor is for operations';
end $$;
set local request.jwt.claims = '{"sub":"6b000000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal2"}';
set local request.jwt.claim.sub = '6b000000-0000-4000-8000-000000000002';
do $$ declare vid uuid; begin
  vid := staff.save_venue('{"zone_id":"c0000000-0000-0000-0000-0000000000ab","name":"Runway Café","category":"cafe","landmark":"by gate A2","walk":3}');
  perform staff.save_hours(vid, '[{"dow":0,"opens":"06:00","closes":"23:00"},{"dow":5,"opens":"20:00","closes":"02:00"}]');
  begin perform staff.save_hours(vid, '[{"dow":9,"opens":"06:00","closes":"23:00"}]'); raise exception 'FAIL: bad day saved';
  exception when others then if sqlerrm <> 'bad_hours' then raise; end if; end;
  begin perform staff.save_hours(vid, '[{"dow":0,"opens":"06:00","closes":"23:00"},{"dow":0,"opens":"06:00","closes":"22:00"}]'); raise exception 'FAIL: duplicate hours saved';
  exception when others then if sqlerrm <> 'duplicate_hours' then raise; end if; end;
  -- closure times are the airport's local time (Asia/Kolkata here)
  perform staff.close_venue(vid, (now() at time zone 'Asia/Kolkata')::timestamp, (now() at time zone 'Asia/Kolkata')::timestamp + interval '2 hours', 'Deep clean');
  begin perform staff.close_venue(vid, (now() at time zone 'Asia/Kolkata')::timestamp + interval '1 hour', (now() at time zone 'Asia/Kolkata')::timestamp + interval '3 hours', 'again');
        raise exception 'FAIL: overlapping closure';
  exception when others then if sqlerrm <> 'closure_overlaps' then raise; end if; end;
  perform staff.save_zone_label('c0000000-0000-0000-0000-0000000000ab', 'Cafés');
  perform staff.save_venue(jsonb_build_object('id', vid, 'zone_id', 'c0000000-0000-0000-0000-0000000000ab', 'name', 'Runway Café', 'category', 'cafe', 'active', false));
  perform set_config('hop.venue', vid::text, true);
end $$;
reset role;
do $$ declare vid uuid := current_setting('hop.venue')::uuid; begin
  if (select count(*) from geo.venue_hours where venue_id = vid) <> 2 then raise exception 'FAIL: hours'; end if;
  if geo.venue_open_at(vid, now() + interval '1 minute') then raise exception 'FAIL: open during a closure'; end if;
  if (select abs(extract(epoch from lower(during) - now())) from geo.venue_closures where venue_id = vid) > 5 then
    raise exception 'FAIL: closure not read in airport time'; end if;
  if (select label from geo.zones where id = 'c0000000-0000-0000-0000-0000000000ab') <> 'Cafés' then raise exception 'FAIL: zone label'; end if;
  if (select is_active from geo.venues where id = vid) then raise exception 'FAIL: not deactivated'; end if;
  if (select count(*) from ops.audit_events where target = 'venue:' || vid) <> 4 then raise exception 'FAIL: venue audit'; end if;
  raise notice 'ok: operations add venues, set hours and closures, rename zones, all audited';
end $$;

-- ---- scope: operations scoped to another airport can't touch this one
update ops.staff set airports = '{a0000000-0000-0000-0000-000000000001}' where user_id = '6b000000-0000-4000-8000-000000000002';
set local role authenticated;
do $$ begin
  if jsonb_path_exists(staff.places(), '$[*] ? (@.iata == "ZZV")') then raise exception 'FAIL: out-of-scope airport listed'; end if;
  perform staff.save_zone_label('c0000000-0000-0000-0000-0000000000ab', 'Nope');
  raise exception 'FAIL: edited an out-of-scope zone';
exception when others then if sqlerrm <> 'no_zone' then raise; end if; raise notice 'ok: places follow the staff member''s airports';
end $$;

reset role;
do $$ begin
  set local role anon;
  perform api.file_grievance('other', 'xxxxxxxxxxxx', 'someone');
  raise exception 'FAIL: anon filed';
exception when insufficient_privilege then raise notice 'ok: complaints need a signed-in traveller (the website form comes with the legal pages)';
end $$;

rollback;
