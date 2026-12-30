-- Edit profile, preview and settings (migration 0012).
\set ON_ERROR_STOP 1
set search_path = public, extensions;
begin;

insert into geo.airports (id, iata, name, city, country_code, tz, geofence, is_live, source, is_test) values
 ('a0000000-0000-0000-0000-0000000000ee','ZZP','Test','Test','IN','Asia/Kolkata',
  st_multi(st_makeenvelope(32.0,32.0,32.1,32.1,4326))::geography, true, 'test', true);
insert into geo.terminals (id, airport_id, code, name, geofence, source) values
 ('b0000000-0000-0000-0000-0000000000ee','a0000000-0000-0000-0000-0000000000ee','T1','Test terminal',
  st_multi(st_makeenvelope(32.04,32.04,32.06,32.06,4326))::geography, 'test');
insert into geo.zones (id, terminal_id, side, pax_area, code, label) values
 ('c0000000-0000-0000-0000-0000000000e1','b0000000-0000-0000-0000-0000000000ee','airside','domestic','A','Pier A');

alter table auth.users add column if not exists phone text;
-- Pia (woman, wants men) has Dating and Networking. Raj (man, wants women) looks at her.
insert into auth.users (id, aud, role, phone) values
 ('a1111111-0000-4000-8000-0000000000e1','authenticated','authenticated','919000000210'),
 ('b2222222-0000-4000-8000-0000000000e2','authenticated','authenticated','919000000211');
insert into core.accounts (id, state, first_name, birth_date, is_selfie_verified) values
 ('a1111111-0000-4000-8000-0000000000e1','active','Pia','1995-01-01', false),
 ('b2222222-0000-4000-8000-0000000000e2','active','Raj','1994-01-01', true);
insert into core.profiles (id, account_id, intent, first_name, gender, show_me, role_title) values
 ('a1111111-0000-4000-8000-00000000e0a1','a1111111-0000-4000-8000-0000000000e1','dating','Pia','woman','{man}', null),
 ('a1111111-0000-4000-8000-00000000e0a2','a1111111-0000-4000-8000-0000000000e1','networking','Pia', null, null, 'Designer'),
 ('b2222222-0000-4000-8000-00000000e0b1','b2222222-0000-4000-8000-0000000000e2','dating','Raj','man','{woman}', null);
insert into core.profile_media (id, profile_id, storage_key, position, state)
select ('e0000000-0000-4000-8000-0000000000e' || n)::uuid, 'a1111111-0000-4000-8000-00000000e0a1',
       'a1111111-0000-4000-8000-0000000000e1/p' || n || '.jpg', n, 'pending_review' from generate_series(0, 3) n;
insert into core.profile_media (id, profile_id, storage_key, position, state) values
 ('e0000000-0000-4000-8000-0000000000f0','a1111111-0000-4000-8000-00000000e0a2','a1111111-0000-4000-8000-0000000000e1/n0.jpg',0,'pending_review');
insert into core.profile_prompts (profile_id, prompt_id, answer, position)
select 'a1111111-0000-4000-8000-00000000e0a1', id, 'Answer ' || id, (row_number() over (order by id) - 1)::smallint
  from (select id from core.prompt_catalogue where intent = 'dating' order by id limit 2) x;
insert into trip.sessions (account_id, airport_id, terminal_id, zone_id, side, pax_area, live_intents, verified_at, free_until, hard_expires_at)
select id, 'a0000000-0000-0000-0000-0000000000ee', 'b0000000-0000-0000-0000-0000000000ee', 'c0000000-0000-0000-0000-0000000000e1',
       'airside', 'domestic', '{dating}', now(), now() + interval '2 hours', now() + interval '3 hours'
  from core.accounts where id in ('a1111111-0000-4000-8000-0000000000e1','b2222222-0000-4000-8000-0000000000e2');

do $$ begin
  if (select completeness from core.profiles where id = 'a1111111-0000-4000-8000-00000000e0a1') <> 46 then   -- 4/6 photos (26) + 2 prompts (20)
    raise exception 'FAIL: completeness %', (select completeness from core.profiles where id = 'a1111111-0000-4000-8000-00000000e0a1'); end if;
  raise notice 'ok: completeness follows photos and prompts';
end $$;

set local role authenticated;
set local request.jwt.claims = '{"sub":"a1111111-0000-4000-8000-0000000000e1","role":"authenticated"}';
set local request.jwt.claim.sub = 'a1111111-0000-4000-8000-0000000000e1';

-- ---- basics
do $$ declare p jsonb; begin
  perform api.save_basics('dating', ' Product lead ', 'Pune', array['English', 'Hindi', 'English', ' '], '{man}', 25, 40);
  p := api.my_profile('dating');
  if p->>'headline' <> 'Product lead' or p->>'home_city' <> 'Pune' or jsonb_array_length(p->'languages') <> 2
     or (p->>'age_min')::int <> 25 or jsonb_array_length(p->'prompts') <> 2 then raise exception 'FAIL: basics %', p; end if;
  if (p->>'completeness')::int <> 76 then raise exception 'FAIL: completeness after basics %', p->>'completeness'; end if;
  if (select (x->>'completeness')::int from jsonb_array_elements(api.me()->'profiles') x where x->>'intent' = 'dating') <> 76
     or (select x->>'main_photo' from jsonb_array_elements(api.me()->'profiles') x where x->>'intent' = 'dating') not like '%p0.jpg' then
    raise exception 'FAIL: me lacks completeness or main photo'; end if;
  begin perform api.save_basics('dating', null, null, null, '{man}', 40, 25); raise exception 'FAIL: bad age range saved';
  exception when others then if sqlerrm <> 'bad_age_range' then raise; end if; end;
  begin perform api.save_basics('dating', null, null, null, '{}', 25, 40); raise exception 'FAIL: dating without who to meet';
  exception when others then if sqlerrm <> 'dating_needs_gender' then raise; end if; end;
  -- networking keeps its role-based headline
  perform api.save_basics('networking', 'ignored', 'Pune', array['English']);
  if api.my_profile('networking')->>'headline' is not null then raise exception 'FAIL: networking headline changed'; end if;
  raise notice 'ok: basics save and check their ranges; networking headline untouched';
end $$;

-- ---- prompts: Dating keeps 2, Networking may have none
do $$ begin
  perform api.save_prompts('networking', '[]');
  begin perform api.save_prompts('dating', '[]'); raise exception 'FAIL: dating emptied';
  exception when others then if sqlerrm <> 'prompts_count' then raise; end if; end;
  raise notice 'ok: networking can have no prompts, dating keeps at least 2';
end $$;

-- ---- photos: reorder, remove keeps order with no gap, minimum kept
do $$ declare ks text[]; begin
  perform api.reorder_photos('dating', array['e0000000-0000-4000-8000-0000000000e3','e0000000-0000-4000-8000-0000000000e0',
                                             'e0000000-0000-4000-8000-0000000000e1','e0000000-0000-4000-8000-0000000000e2']::uuid[]);
  select array_agg(storage_key order by position) into ks from api.my_photos('dating');
  if ks[1] not like '%p3.jpg' or ks[2] not like '%p0.jpg' then raise exception 'FAIL: order %', ks; end if;
  if (select state from api.my_photos('dating') where id = 'e0000000-0000-4000-8000-0000000000e3') <> 'pending_review' then raise exception 'FAIL: state lost'; end if;
  begin perform api.reorder_photos('dating', array['e0000000-0000-4000-8000-0000000000e3']::uuid[]); raise exception 'FAIL: partial order accepted';
  exception when others then if sqlerrm <> 'bad_order' then raise; end if; end;
  begin perform api.reorder_photos('dating', array['e0000000-0000-4000-8000-0000000000f0','e0000000-0000-4000-8000-0000000000e0',
                                                   'e0000000-0000-4000-8000-0000000000e1','e0000000-0000-4000-8000-0000000000e2']::uuid[]);
        raise exception 'FAIL: another profile''s photo accepted';
  exception when others then if sqlerrm <> 'bad_order' then raise; end if; end;

  perform api.remove_photo('e0000000-0000-4000-8000-0000000000e0');
  if (select array_agg(position order by position) from api.my_photos('dating')) <> array[0,1,2]::smallint[] then raise exception 'FAIL: gap after remove'; end if;
  begin perform api.remove_photo('e0000000-0000-4000-8000-0000000000e1'); raise exception 'FAIL: went below 3 photos';
  exception when others then if sqlerrm <> 'photo_minimum' then raise; end if; end;
  raise notice 'ok: photos reorder, removing closes the gap, a live profile keeps 3';
end $$;

-- ---- preview is the same card others get
do $$ declare mine jsonb; begin
  mine := api.my_card('dating');
  if mine->>'first_name' <> 'Pia' or jsonb_array_length(mine->'photos') <> 3 or mine->>'zone_code' <> 'A'
     or mine->>'headline' <> 'Product lead' or (mine->>'matched')::boolean then raise exception 'FAIL: my card %', mine; end if;
  if mine::text ~ 'flight|gate|seat|phone' then raise exception 'FAIL: card shows private travel details'; end if;
  perform set_config('hop.card', mine::text, true);
end $$;
set local request.jwt.claims = '{"sub":"b2222222-0000-4000-8000-0000000000e2","role":"authenticated"}';
set local request.jwt.claim.sub = 'b2222222-0000-4000-8000-0000000000e2';
do $$ begin
  if api.profile_card('a1111111-0000-4000-8000-00000000e0a1') <> current_setting('hop.card')::jsonb then
    raise exception 'FAIL: preview differs from what Raj sees'; end if;
  raise notice 'ok: the preview is exactly the card another traveller gets';
end $$;

-- ---- settings and visibility
set local request.jwt.claims = '{"sub":"a1111111-0000-4000-8000-0000000000e1","role":"authenticated"}';
set local request.jwt.claim.sub = 'a1111111-0000-4000-8000-0000000000e1';
do $$ declare s jsonb; begin
  s := api.my_settings();
  if s->>'time_format' <> '24h' or not (s->'notify'->>'likes')::boolean or s->>'phone' <> '+91 ••••• ••210' then raise exception 'FAIL: defaults %', s; end if;
  perform api.save_settings('{"time_format":"12h","notify":{"likes":false}}');
  s := api.my_settings();
  if s->>'time_format' <> '12h' or (s->'notify'->>'likes')::boolean or not (s->'notify'->>'messages')::boolean then raise exception 'FAIL: saved %', s; end if;
  begin perform api.save_settings('{"notify":{"spam":true}}'); raise exception 'FAIL: unknown notification kind';
  exception when others then if sqlerrm <> 'bad_setting' then raise; end if; end;
  raise notice 'ok: settings default, save partially and refuse unknown values; phone is masked';
end $$;

do $$ begin
  perform api.set_visible('dating', false);
  if (select 'dating' = any(live_intents) from api.my_session()) then raise exception 'FAIL: hidden mode still live'; end if;
  begin perform api.discover('dating'); raise exception 'FAIL: hidden profile browsed';
  exception when others then if sqlerrm <> 'intent_not_live' then raise; end if; end;
  begin perform api.send_like('b2222222-0000-4000-8000-00000000e0b1', 'profile', null, null, null, null, gen_random_uuid());
        raise exception 'FAIL: hidden profile sent a like';
  exception when others then if sqlerrm <> 'profile_hidden' then raise; end if; end;
  raise notice 'ok: a hidden profile leaves the trip and can''t send likes';
end $$;

do $$ declare n int; begin
  perform set_config('request.jwt.claims', '{"sub":"b2222222-0000-4000-8000-0000000000e2","role":"authenticated"}', true);
  perform set_config('request.jwt.claim.sub', 'b2222222-0000-4000-8000-0000000000e2', true);
  select count(*) into n from api.discover('dating') where first_name = 'Pia';
  if n <> 0 then raise exception 'FAIL: hidden profile in the deck'; end if;
  perform set_config('request.jwt.claims', '{"sub":"a1111111-0000-4000-8000-0000000000e1","role":"authenticated"}', true);
  perform set_config('request.jwt.claim.sub', 'a1111111-0000-4000-8000-0000000000e1', true);
  perform api.set_visible('dating', true);
  if not (select 'dating' = any(live_intents) from api.my_session()) then raise exception 'FAIL: shown mode not back on the trip'; end if;
  perform api.set_verified_only(true);       -- Raj is verified, so he still sees her
  perform set_config('request.jwt.claims', '{"sub":"b2222222-0000-4000-8000-0000000000e2","role":"authenticated"}', true);
  perform set_config('request.jwt.claim.sub', 'b2222222-0000-4000-8000-0000000000e2', true);
  select count(*) into n from api.discover('dating') where first_name = 'Pia';
  if n <> 1 then raise exception 'FAIL: verified traveller lost her'; end if;
  raise notice 'ok: Show me in Dating hides and shows; verified only lets verified people through';
end $$;

reset role;
update core.accounts set is_selfie_verified = false where id = 'b2222222-0000-4000-8000-0000000000e2';
set local role authenticated;
do $$ declare n int; begin
  select count(*) into n from api.discover('dating') where first_name = 'Pia';
  if n <> 0 then raise exception 'FAIL: unverified traveller sees a verified-only profile'; end if;
  raise notice 'ok: verified only hides you from unverified travellers';
end $$;

-- ---- turning a profile back on needs what going live needed
set local request.jwt.claims = '{"sub":"a1111111-0000-4000-8000-0000000000e1","role":"authenticated"}';
set local request.jwt.claim.sub = 'a1111111-0000-4000-8000-0000000000e1';
do $$ begin perform api.set_visible('networking', false); end $$;
reset role;
update core.profiles set role_title = null where id = 'a1111111-0000-4000-8000-00000000e0a2';
set local role authenticated;
do $$ begin
  perform api.set_visible('networking', true);
  raise exception 'FAIL: incomplete profile turned on';
exception when others then if sqlerrm <> 'profile_incomplete' then raise; end if; raise notice 'ok: an incomplete profile can''t be turned back on';
end $$;

reset role;
do $$ begin
  set local role anon;
  perform api.my_settings();
  raise exception 'FAIL: anon read settings';
exception when insufficient_privilege then raise notice 'ok: settings are for signed-in travellers';
end $$;

rollback;
