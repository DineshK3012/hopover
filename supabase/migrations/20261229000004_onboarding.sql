-- Hopover · onboarding (FR-01.5 … 01.13, HOP-022/023/025/026/027/029)
-- Order in the app: name → birthday → intent → photos → prompts → networking details → house rules.
-- The selfie check (FR-01.11) comes later with the liveness vendor.
set search_path = public, extensions;

alter table core.accounts add column first_name text check (char_length(first_name) between 1 and 30);

-- Under-18 sign-ups are closed for good for that phone (FR-01.6). Hash only, never the number.
create table safety.age_blocks (
  phone_hash bytea primary key,
  created_at timestamptz not null default now()
);

-- Seed prompts from the kit's prompt picker (versioned; likes point at a prompt version).
insert into core.prompt_catalogue (intent, category, text) values
 ('dating', 'dating', 'My go-to airport ritual…'),
 ('dating', 'dating', 'The quickest way to win me over…'),
 ('dating', 'dating', 'A green flag I look for…'),
 ('networking', 'networking', 'Ask me about…'),
 ('networking', 'networking', 'Right now I’m building…'),
 ('networking', 'networking', 'Coffee’s on me if you know about…'),
 (null, 'travel', 'I’m flying to…'),
 (null, 'travel', 'Best layover I’ve had…'),
 (null, 'travel', 'Window or aisle, and why…');

create or replace function core.phone_hash(uid uuid) returns bytea
language plpgsql stable security definer set search_path = '' as $$
declare ph text;
begin
  -- TODO(HOP-020): HMAC with a server secret from Vault instead of a plain digest.
  execute 'select phone from auth.users where id = $1' into ph using uid;   -- late-bound: test image has no phone column
  return extensions.digest('hopover-phone:' || coalesce(ph, uid::text), 'sha256');
end $$;

create or replace function core.my_uid() returns uuid
language plpgsql stable set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  return uid;
end $$;

-- An onboarding-or-active account the caller owns.
create or replace function core.require_onboarding() returns uuid
language plpgsql stable set search_path = '' as $$
declare uid uuid := core.my_uid(); st core.account_state;
begin
  select state into st from core.accounts where id = uid;
  if st is null then raise exception 'no_account'; end if;
  if st not in ('onboarding', 'active') then raise exception 'account_not_active' using errcode = '42501'; end if;
  return uid;
end $$;

-- ---------------------------------------------------------------- me
create or replace function api.me() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when a.id is null then jsonb_build_object('has_account', false, 'age_blocked',
              exists (select 1 from safety.age_blocks b where b.phone_hash = core.phone_hash(auth.uid())))
  else jsonb_build_object(
    'has_account', true,
    'state', a.state,
    'first_name', a.first_name,
    'age', extract(year from age(a.birth_date))::int,
    'house_rules_version', a.house_rules_version,
    'profiles', coalesce((select jsonb_agg(jsonb_build_object(
        'intent', p.intent, 'gender', p.gender, 'show_me', p.show_me,
        'role_title', p.role_title, 'industry', p.industry, 'company_name', p.company_name, 'show_company', p.show_company,
        'can_help_with', p.can_help_with, 'looking_for', p.looking_for,
        'photos', (select count(*) from core.profile_media m where m.profile_id = p.id and m.state in ('pending_review','approved')),
        'prompts', (select count(*) from core.profile_prompts q where q.profile_id = p.id)) order by p.intent)
      from core.profiles p where p.account_id = a.id), '[]'::jsonb))
  end
  from (select auth.uid() as uid) x left join core.accounts a on a.id = x.uid;
$$;

-- ---------------------------------------------------------------- name + birthday
-- Returns 'ok', or 'age_blocked' when the person is under 18 (the block must be saved, so no exception).
create or replace function api.start_account(p_first_name text, p_birth_date date) returns text
language plpgsql security definer set search_path = '' as $$
declare uid uuid := core.my_uid(); ph bytea := core.phone_hash(uid); name text := btrim(p_first_name);
begin
  if exists (select 1 from core.accounts where id = uid) then raise exception 'already_started'; end if;
  if exists (select 1 from safety.age_blocks where phone_hash = ph) then raise exception 'age_blocked'; end if;
  if name is null or char_length(name) not between 1 and 30 or regexp_replace(name, '[ ''’-]', '', 'g') !~ '^[^[:digit:][:punct:][:space:][:cntrl:]]+$' then
    raise exception 'bad_name'; end if;   -- no digits or symbols; works for Devanagari and other scripts
  if p_birth_date is null or p_birth_date > current_date or p_birth_date < current_date - interval '100 years' then
    raise exception 'bad_birth_date'; end if;
  if p_birth_date > (now() at time zone 'utc')::date - interval '18 years' then
    insert into safety.age_blocks (phone_hash) values (ph) on conflict do nothing;
    insert into ops.audit_events (actor, action, target) values ('user:' || uid, 'age_blocked', 'signup');
    return 'age_blocked';
  end if;
  insert into core.accounts (id, state, birth_date, first_name, onboarding_step) values (uid, 'onboarding', p_birth_date, name, 3);
  return 'ok';
end $$;

-- ---------------------------------------------------------------- intent (+ dating basics)
create or replace function api.set_intents(p_intents core.intent[], p_gender core.gender default null,
                                           p_show_me core.gender[] default null) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := core.require_onboarding(); nm text;
begin
  if coalesce(array_length(p_intents, 1), 0) = 0 then raise exception 'no_intent'; end if;
  if 'dating' = any(p_intents) and (p_gender is null or coalesce(array_length(p_show_me, 1), 0) = 0) then
    raise exception 'dating_needs_gender'; end if;
  select first_name into nm from core.accounts where id = uid;
  insert into core.profiles (account_id, intent, first_name, gender, show_me)
  select uid, i, nm, case when i = 'dating' then p_gender end, case when i = 'dating' then p_show_me end
  from unnest(p_intents) i
  on conflict (account_id, intent) do update
    set gender = excluded.gender, show_me = excluded.show_me, is_visible = true, updated_at = now();
  -- an intent left out is hidden, not deleted: it can come back later with its photos and prompts
  update core.profiles set is_visible = false, updated_at = now()
   where account_id = uid and not (intent = any(p_intents));
  update core.accounts set onboarding_step = greatest(onboarding_step, 4), updated_at = now() where id = uid;
end $$;

-- ---------------------------------------------------------------- photos
-- The app uploads to storage bucket `profile-photos` at <uid>/<file> (storage policy below), then records it here.
-- The moderation worker (HOP-024) moves photos from pending_review to approved; until then only the owner sees them.
create or replace function api.add_photo(p_intent core.intent, p_storage_key text, p_position smallint) returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := core.require_onboarding(); pid uuid; mid uuid;
begin
  if p_storage_key is null or split_part(p_storage_key, '/', 1) <> uid::text then raise exception 'bad_photo'; end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'profile-photos' and o.name = p_storage_key) then
    raise exception 'photo_not_uploaded'; end if;
  select id into pid from core.profiles where account_id = uid and intent = p_intent;
  if pid is null then raise exception 'no_profile'; end if;
  if p_position not between 0 and 5 then raise exception 'bad_position'; end if;
  update core.profile_media set state = 'removed' where profile_id = pid and position = p_position and state <> 'removed';
  insert into core.profile_media (profile_id, storage_key, position, state) values (pid, p_storage_key, p_position, 'pending_review')
  returning id into mid;
  return mid;
end $$;

create or replace function api.my_photos(p_intent core.intent)
returns table (id uuid, storage_key text, "position" smallint, state core.media_state)
language sql stable security definer set search_path = '' as $$
  select m.id, m.storage_key, m.position, m.state from core.profile_media m
  join core.profiles p on p.id = m.profile_id
  where p.account_id = auth.uid() and p.intent = p_intent and m.state in ('pending_review','approved')
  order by m.position;
$$;

create or replace function api.remove_photo(p_photo uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := core.require_onboarding();
begin
  update core.profile_media m set state = 'removed' from core.profiles p
   where m.id = p_photo and p.id = m.profile_id and p.account_id = uid;
end $$;

-- ---------------------------------------------------------------- prompts
create or replace function api.prompt_catalogue(p_intent core.intent)
returns table (id smallint, category text, text text)
language sql stable security definer set search_path = '' as $$
  select c.id, c.category, c.text from core.prompt_catalogue c
  where c.is_active and (c.intent = p_intent or c.intent is null) order by c.category = 'travel', c.id;
$$;

-- p_answers: [{"prompt_id": 1, "answer": "…"}, …] in display order, 2 or 3 items.
create or replace function api.save_prompts(p_intent core.intent, p_answers jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := core.require_onboarding(); pid uuid; n int := jsonb_array_length(coalesce(p_answers, '[]'));
begin
  if n not between 2 and 3 then raise exception 'prompts_count'; end if;
  select id into pid from core.profiles where account_id = uid and intent = p_intent;
  if pid is null then raise exception 'no_profile'; end if;
  if exists (select 1 from jsonb_array_elements(p_answers) e
             where char_length(btrim(e->>'answer')) not between 1 and 150
                or not exists (select 1 from core.prompt_catalogue c where c.id = (e->>'prompt_id')::smallint and c.is_active
                               and (c.intent = p_intent or c.intent is null))) then
    raise exception 'bad_prompt'; end if;
  if (select count(distinct e->>'prompt_id') from jsonb_array_elements(p_answers) e) <> n then raise exception 'bad_prompt'; end if;
  delete from core.profile_prompts where profile_id = pid;
  insert into core.profile_prompts (profile_id, prompt_id, answer, position)
  select pid, (e->>'prompt_id')::smallint, btrim(e->>'answer'), (o - 1)::smallint
  from jsonb_array_elements(p_answers) with ordinality as t(e, o);
  update core.profiles set version = version + 1, updated_at = now() where id = pid;
end $$;

-- ---------------------------------------------------------------- networking details
create or replace function api.save_networking(p_role text, p_industry text, p_company text, p_show_company boolean,
                                               p_can_help text[], p_looking text[]) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := core.require_onboarding();
begin
  if char_length(btrim(coalesce(p_role, ''))) not between 1 and 60 then raise exception 'bad_role'; end if;
  if coalesce(array_length(p_can_help, 1), 0) > 8 or coalesce(array_length(p_looking, 1), 0) > 8 then raise exception 'too_many_tags'; end if;
  update core.profiles set role_title = btrim(p_role), industry = nullif(btrim(p_industry), ''),
         company_name = nullif(btrim(p_company), ''), show_company = coalesce(p_show_company, false) and nullif(btrim(p_company), '') is not null,
         can_help_with = coalesce(p_can_help, '{}'), looking_for = coalesce(p_looking, '{}'),
         headline = btrim(p_role) || coalesce(' · ' || nullif(btrim(p_industry), ''), ''),
         version = version + 1, updated_at = now()
   where account_id = uid and intent = 'networking';
  if not found then raise exception 'no_profile'; end if;
end $$;

-- ---------------------------------------------------------------- house rules → active
-- Everything a visible profile needs must be in place before the account goes live.
create or replace function api.accept_house_rules(p_version int) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := core.require_onboarding(); missing text;
begin
  if p_version is distinct from 1 then raise exception 'old_house_rules'; end if;
  select string_agg(reason, ',') into missing from (
    select 'no_profile' reason where not exists (select 1 from core.profiles where account_id = uid and is_visible)
    union all
    select p.intent || '_photos' from core.profiles p where p.account_id = uid and p.is_visible
      and (select count(*) from core.profile_media m where m.profile_id = p.id and m.state in ('pending_review','approved'))
          < case when p.intent = 'dating' then 3 else 1 end
    union all
    select 'dating_prompts' from core.profiles p where p.account_id = uid and p.is_visible and p.intent = 'dating'
      and (select count(*) from core.profile_prompts q where q.profile_id = p.id) < 2
    union all
    select 'networking_role' from core.profiles p where p.account_id = uid and p.is_visible and p.intent = 'networking'
      and p.role_title is null
  ) x;
  if missing is not null then raise exception 'incomplete:%', missing; end if;
  update core.accounts set house_rules_version = p_version, house_rules_accepted_at = now(), rules_reminded_at = now(),
         state = 'active', onboarding_step = 9, updated_at = now()
   where id = uid;
  insert into ops.audit_events (actor, action, target) values ('user:' || uid, 'house_rules_accepted', 'v' || p_version);
end $$;

-- ---------------------------------------------------------------- storage: private profile photos
-- Guarded: the plain Postgres image used by `pnpm db:test` has no storage service.
do $$ begin
  if to_regclass('storage.buckets') is null then raise notice 'storage not present, skipping bucket'; return; end if;
  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('profile-photos', 'profile-photos', false, 10485760, array['image/jpeg', 'image/png', 'image/heic', 'image/webp'])
  on conflict (id) do nothing;
  execute $p$create policy "own photos: upload" on storage.objects for insert to authenticated
    with check (bucket_id = 'profile-photos' and (storage.foldername(name))[1] = auth.uid()::text)$p$;
  execute $p$create policy "own photos: read" on storage.objects for select to authenticated
    using (bucket_id = 'profile-photos' and (storage.foldername(name))[1] = auth.uid()::text)$p$;
  execute $p$create policy "own photos: delete" on storage.objects for delete to authenticated
    using (bucket_id = 'profile-photos' and (storage.foldername(name))[1] = auth.uid()::text)$p$;
end $$;

-- ---------------------------------------------------------------- grants
revoke execute on all functions in schema core from public, anon, authenticated;
revoke all on function api.me(), api.start_account(text, date), api.set_intents(core.intent[], core.gender, core.gender[]),
  api.add_photo(core.intent, text, smallint), api.my_photos(core.intent), api.remove_photo(uuid),
  api.prompt_catalogue(core.intent), api.save_prompts(core.intent, jsonb),
  api.save_networking(text, text, text, boolean, text[], text[]), api.accept_house_rules(int) from public, anon;
grant execute on function api.me(), api.start_account(text, date), api.set_intents(core.intent[], core.gender, core.gender[]),
  api.add_photo(core.intent, text, smallint), api.my_photos(core.intent), api.remove_photo(uuid),
  api.prompt_catalogue(core.intent), api.save_prompts(core.intent, jsonb),
  api.save_networking(text, text, text, boolean, text[], text[]), api.accept_house_rules(int) to authenticated;
