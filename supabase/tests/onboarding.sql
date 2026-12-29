-- Onboarding rules (migration 0004): name + birthday, 18+ gate, intents, photos, prompts, networking, house rules.
\set ON_ERROR_STOP 1
set search_path = public, extensions;
begin;

-- The plain Postgres image has no storage service; a stand-in table is enough for add_photo's check.
do $$ begin
  if to_regclass('storage.objects') is null then
    create schema if not exists storage;
    create table storage.objects (bucket_id text, name text);
  end if;
end $$;

alter table auth.users add column if not exists phone text;   -- the plain test image lacks it
insert into auth.users (id, aud, role, phone) values
 ('44444444-4444-4444-4444-444444444444','authenticated','authenticated','919000000044'),
 ('55555555-5555-5555-5555-555555555555','authenticated','authenticated','919000000055');
insert into storage.objects (bucket_id, name) select 'profile-photos', '44444444-4444-4444-4444-444444444444/p' || n || '.jpg' from generate_series(0, 3) n;

set local role authenticated;

-- ---- a teenager is turned away for good
set local request.jwt.claims = '{"sub":"55555555-5555-5555-5555-555555555555","role":"authenticated"}';
set local request.jwt.claim.sub = '55555555-5555-5555-5555-555555555555';
do $$ begin
  if api.start_account('Teen', (current_date - interval '16 years')::date) <> 'age_blocked' then raise exception 'FAIL: minor got in'; end if;
  if not (api.me()->>'age_blocked')::boolean then raise exception 'FAIL: block not recorded'; end if;
  perform api.start_account('Teen', date '1990-01-01');
  raise exception 'FAIL: changed birthday accepted';
exception when others then if sqlerrm <> 'age_blocked' then raise; end if; raise notice 'ok: under 18 closed, birthday cannot be changed to retry';
end $$;

-- ---- an adult goes through every step
set local request.jwt.claims = '{"sub":"44444444-4444-4444-4444-444444444444","role":"authenticated"}';
set local request.jwt.claim.sub = '44444444-4444-4444-4444-444444444444';
do $$ begin
  perform api.start_account('Zoya2', date '1996-04-02');
  raise exception 'FAIL: digits in name';
exception when others then if sqlerrm <> 'bad_name' then raise; end if; raise notice 'ok: names have no digits or symbols';
end $$;

do $$ declare me jsonb; begin
  if (api.me()->>'has_account')::boolean then raise exception 'FAIL: account before start'; end if;
  if api.start_account('  Zoya ', date '1996-04-02') <> 'ok' then raise exception 'FAIL: start'; end if;
  me := api.me();
  if me->>'state' <> 'onboarding' or me->>'first_name' <> 'Zoya' then raise exception 'FAIL: me %', me; end if;
  raise notice 'ok: account started in onboarding';
end $$;

do $$ begin
  perform api.start_account('Zoya', date '1996-04-02');
  raise exception 'FAIL: second start';
exception when others then if sqlerrm <> 'already_started' then raise; end if; raise notice 'ok: account starts once';
end $$;

do $$ begin
  perform api.set_intents('{dating}');
  raise exception 'FAIL: dating without gender';
exception when others then if sqlerrm <> 'dating_needs_gender' then raise; end if; raise notice 'ok: dating needs gender and show-me';
end $$;

do $$ begin
  perform api.check_in(28.555, 77.085, 20, gen_random_uuid(), now() + interval '1 hour', '{dating}');
  raise exception 'FAIL: onboarding account checked in';
exception when others then if sqlerrm <> 'account_not_active' then raise; end if; raise notice 'ok: no check-in before onboarding ends';
end $$;

do $$ begin
  perform api.set_intents('{dating,networking}', 'woman', '{man}');
  perform api.add_photo('dating', '44444444-4444-4444-4444-444444444444/p0.jpg', 0::smallint);
  perform api.add_photo('dating', '44444444-4444-4444-4444-444444444444/p1.jpg', 1::smallint);
end $$;

do $$ begin
  perform api.accept_house_rules(1);
  raise exception 'FAIL: incomplete profile went live';
exception when others then
  if sqlerrm not like 'incomplete:%dating_photos%' or sqlerrm not like '%dating_prompts%' or sqlerrm not like '%networking_role%' then raise; end if;
  raise notice 'ok: house rules need photos, prompts and role first (%)', sqlerrm;
end $$;

do $$ begin
  perform api.add_photo('dating', '55555555-5555-5555-5555-555555555555/x.jpg', 2::smallint);
  raise exception 'FAIL: someone else''s photo accepted';
exception when others then if sqlerrm <> 'bad_photo' then raise; end if; raise notice 'ok: only your own photos';
end $$;

do $$ begin
  perform api.add_photo('dating', '44444444-4444-4444-4444-444444444444/missing.jpg', 2::smallint);
  raise exception 'FAIL: photo that was never uploaded';
exception when others then if sqlerrm <> 'photo_not_uploaded' then raise; end if; raise notice 'ok: photo must be uploaded first';
end $$;

do $$ declare d smallint; t smallint; begin
  select id into d from api.prompt_catalogue('dating') where category = 'dating' limit 1;
  select id into t from api.prompt_catalogue('dating') where category = 'travel' limit 1;
  begin
    perform api.save_prompts('dating', jsonb_build_array(jsonb_build_object('prompt_id', d, 'answer', 'Chai at gate 42')));
    raise exception 'FAIL: one prompt accepted';
  exception when others then if sqlerrm <> 'prompts_count' then raise; end if;
  end;
  if exists (select 1 from api.prompt_catalogue('dating') where category = 'networking') then raise exception 'FAIL: networking prompt offered for dating'; end if;
  perform api.save_prompts('dating', jsonb_build_array(jsonb_build_object('prompt_id', d, 'answer', 'Chai at gate 42'),
                                                       jsonb_build_object('prompt_id', t, 'answer', 'Goa, finally')));
  perform api.add_photo('dating', '44444444-4444-4444-4444-444444444444/p2.jpg', 2::smallint);
  perform api.add_photo('networking', '44444444-4444-4444-4444-444444444444/p3.jpg', 0::smallint);
  perform api.save_networking('Product designer', 'Fintech', 'Acme', false, '{Hiring}', '{Founders}');
  perform api.accept_house_rules(1);
  if api.me()->>'state' <> 'active' then raise exception 'FAIL: not active'; end if;
  raise notice 'ok: complete profile accepts the house rules and goes live';
end $$;

do $$ declare n int; begin
  select count(*) into n from api.my_photos('dating');
  if n <> 3 then raise exception 'FAIL: my_photos %', n; end if;
  perform api.add_photo('dating', '44444444-4444-4444-4444-444444444444/p3.jpg', 0::smallint);
  select count(*) into n from api.my_photos('dating');
  if n <> 3 then raise exception 'FAIL: replacing a photo changed the count to %', n; end if;
  raise notice 'ok: replacing a photo keeps one per position';
end $$;

do $$ begin
  perform 1 from core.profiles limit 1;
  raise exception 'FAIL: client read profiles';
exception when insufficient_privilege then raise notice 'ok: profiles closed to clients';
end $$;

rollback;
