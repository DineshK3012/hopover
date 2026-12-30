-- Hopover · edit your profile, preview it, and settings (HOP-030, HOP-113 part, HOP-101 preferences).
-- Plan: docs/plans/10-you-and-settings.md (PR #11).

-- ---------------------------------------------------------------- completeness
-- "Profile 80%" on the You tab, also used by discovery's score. Kept on the row by triggers.
create or replace function core.completeness(p core.profiles) returns smallint
language sql stable set search_path = '' as $$
  with c as (
    select (select count(*) from core.profile_media m where m.profile_id = p.id and m.state in ('pending_review','approved')) photos,
           (select count(*) from core.profile_prompts q where q.profile_id = p.id) prompts)
  select (case when p.intent = 'dating' then
            least(c.photos, 6) * 40 / 6 + least(c.prompts, 3) * 10
            + (p.headline is not null)::int * 10 + (p.home_city is not null)::int * 10 + (cardinality(p.languages) > 0)::int * 10
          else
            least(c.photos, 3) * 40 / 3 + least(c.prompts, 3) * 5
            + (p.role_title is not null)::int * 15 + (p.industry is not null)::int * 10
            + (cardinality(p.can_help_with) + cardinality(p.looking_for) > 0)::int * 10 + (cardinality(p.languages) > 0)::int * 10
          end)::smallint
  from c;
$$;

create or replace function core.profiles_completeness() returns trigger
language plpgsql set search_path = '' as $$
begin new.completeness := core.completeness(new); return new; end $$;
create trigger profiles_completeness before insert or update on core.profiles
  for each row execute function core.profiles_completeness();

-- A photo or prompt change touches its profile once per statement (which recomputes it, above).
create or replace function core.touch_profiles() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    update core.profiles set updated_at = now() where id in (select distinct profile_id from gone);
  else
    update core.profiles set updated_at = now() where id in (select distinct profile_id from changed);
  end if;
  return null;
end $$;
-- Transition tables allow one event per trigger, so three each.
create trigger media_ins_touch after insert on core.profile_media referencing new table as changed
  for each statement execute function core.touch_profiles();
create trigger media_upd_touch after update on core.profile_media referencing new table as changed
  for each statement execute function core.touch_profiles();
create trigger media_del_touch after delete on core.profile_media referencing old table as gone
  for each statement execute function core.touch_profiles();
create trigger prompts_ins_touch after insert on core.profile_prompts referencing new table as changed
  for each statement execute function core.touch_profiles();
create trigger prompts_upd_touch after update on core.profile_prompts referencing new table as changed
  for each statement execute function core.touch_profiles();
create trigger prompts_del_touch after delete on core.profile_prompts referencing old table as gone
  for each statement execute function core.touch_profiles();

update core.profiles set updated_at = updated_at;   -- fill in existing rows

-- ---------------------------------------------------------------- go-live minimums
-- What a visible profile needs: Dating 3 photos and 2 prompts, Networking 1 photo and a role.
create or replace function core.min_photos(i core.intent) returns int
language sql immutable set search_path = '' as $$ select case when i = 'dating' then 3 else 1 end $$;

create or replace function core.profile_ready(p core.profiles) returns boolean
language sql stable set search_path = '' as $$
  select (select count(*) from core.profile_media m where m.profile_id = p.id and m.state in ('pending_review','approved')) >= core.min_photos(p.intent)
     and (p.intent <> 'dating' or (select count(*) from core.profile_prompts q where q.profile_id = p.id) >= 2)
     and (p.intent <> 'networking' or p.role_title is not null);
$$;

-- ---------------------------------------------------------------- me: + completeness, visibility and main photo (You tab)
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
        'prompts', (select count(*) from core.profile_prompts q where q.profile_id = p.id),
        'completeness', p.completeness, 'visible', p.is_visible,
        'main_photo', (select m.storage_key from core.profile_media m where m.profile_id = p.id
                        and m.state in ('pending_review','approved') order by m.position limit 1)) order by p.intent)
      from core.profiles p where p.account_id = a.id), '[]'::jsonb))
  end
  from (select auth.uid() as uid) x left join core.accounts a on a.id = x.uid;
$$;

-- ---------------------------------------------------------------- what the editor shows
create or replace function api.my_profile(p_intent core.intent) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'intent', p.intent, 'first_name', p.first_name, 'age', extract(year from age(a.birth_date))::int,
    'headline', p.headline, 'home_city', p.home_city, 'languages', p.languages,
    'gender', p.gender, 'show_me', p.show_me, 'age_min', p.age_min, 'age_max', p.age_max,
    'role_title', p.role_title, 'industry', p.industry, 'company_name', p.company_name, 'show_company', p.show_company,
    'can_help_with', p.can_help_with, 'looking_for', p.looking_for,
    'visible', p.is_visible, 'completeness', p.completeness,
    'prompts', coalesce((select jsonb_agg(jsonb_build_object('prompt_id', c.id, 'category', c.category, 'text', c.text, 'answer', q.answer)
                                          order by q.position)
                         from core.profile_prompts q join core.prompt_catalogue c on c.id = q.prompt_id where q.profile_id = p.id), '[]'))
  from core.profiles p join core.accounts a on a.id = p.account_id
  where p.account_id = core.require_onboarding() and p.intent = p_intent;
$$;

-- ---------------------------------------------------------------- basics
-- Dating: headline (work), home city, languages, who you'd like to meet and the age range.
-- Networking: home city and languages (its headline comes from the role, in save_networking).
create or replace function api.save_basics(p_intent core.intent, p_headline text, p_home_city text, p_languages text[],
                                           p_show_me core.gender[] default null, p_age_min int default null, p_age_max int default null)
returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := core.require_onboarding(); langs text[];
begin
  if char_length(btrim(coalesce(p_headline, ''))) > 80 then raise exception 'bad_headline'; end if;
  if char_length(btrim(coalesce(p_home_city, ''))) > 40 then raise exception 'bad_city'; end if;
  select coalesce(array_agg(distinct btrim(l)), '{}') into langs from unnest(coalesce(p_languages, '{}')) l where btrim(l) <> '';
  if cardinality(langs) > 6 or exists (select 1 from unnest(langs) l where char_length(l) > 20) then raise exception 'bad_languages'; end if;
  if p_intent = 'dating' then
    if coalesce(cardinality(p_show_me), 0) = 0 then raise exception 'dating_needs_gender'; end if;
    if p_age_min is null or p_age_max is null or p_age_min < 18 or p_age_max > 99 or p_age_min > p_age_max then raise exception 'bad_age_range'; end if;
  end if;
  update core.profiles set
    headline = case when p_intent = 'dating' then nullif(btrim(p_headline), '') else headline end,
    home_city = nullif(btrim(p_home_city), ''), languages = langs,
    show_me = case when p_intent = 'dating' then p_show_me else show_me end,
    age_min = case when p_intent = 'dating' then p_age_min else age_min end,
    age_max = case when p_intent = 'dating' then p_age_max else age_max end,
    version = version + 1, updated_at = now()
  where account_id = uid and intent = p_intent;
  if not found then raise exception 'no_profile'; end if;
end $$;

-- Networking may have no prompts; Dating keeps 2 or 3.
create or replace function api.save_prompts(p_intent core.intent, p_answers jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := core.require_onboarding(); pid uuid; n int := jsonb_array_length(coalesce(p_answers, '[]'));
begin
  if n not between (case when p_intent = 'dating' then 2 else 0 end) and 3 then raise exception 'prompts_count'; end if;
  select id into pid from core.profiles where account_id = uid and intent = p_intent;
  if pid is null then raise exception 'no_profile'; end if;
  if exists (select 1 from jsonb_array_elements(coalesce(p_answers, '[]')) e
             where char_length(btrim(e->>'answer')) not between 1 and 150
                or not exists (select 1 from core.prompt_catalogue c where c.id = (e->>'prompt_id')::smallint and c.is_active
                               and (c.intent = p_intent or c.intent is null))) then
    raise exception 'bad_prompt'; end if;
  if (select count(distinct e->>'prompt_id') from jsonb_array_elements(coalesce(p_answers, '[]')) e) <> n then raise exception 'bad_prompt'; end if;
  delete from core.profile_prompts where profile_id = pid;
  insert into core.profile_prompts (profile_id, prompt_id, answer, position)
  select pid, (e->>'prompt_id')::smallint, btrim(e->>'answer'), (o - 1)::smallint
  from jsonb_array_elements(coalesce(p_answers, '[]')) with ordinality as t(e, o);
  update core.profiles set version = version + 1, updated_at = now() where id = pid;
end $$;

-- ---------------------------------------------------------------- photo order
-- Puts a profile's shown photos at positions 0, 1, 2… in the given order. The unique index on
-- (profile, position) only covers shown photos and is checked row by row, so they are parked first.
create or replace function core.place_photos(pid uuid, ids uuid[]) returns void
language plpgsql set search_path = '' as $$
declare st core.media_state[];
begin
  select array_agg(m.state order by u.o) into st
  from unnest(ids) with ordinality u(id, o) join core.profile_media m on m.id = u.id;
  update core.profile_media set state = 'uploading' where id = any(ids);
  update core.profile_media m set position = (u.o - 1)::smallint, state = st[u.o]
  from unnest(ids) with ordinality u(id, o) where m.id = u.id;
end $$;

create or replace function api.reorder_photos(p_intent core.intent, p_ids uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := core.require_onboarding(); pid uuid;
begin
  select id into pid from core.profiles where account_id = uid and intent = p_intent;
  if pid is null then raise exception 'no_profile'; end if;
  if (select array_agg(id order by id) from core.profile_media where profile_id = pid and state in ('pending_review','approved'))
     is distinct from (select array_agg(distinct x order by x) from unnest(p_ids) x)
     or cardinality(p_ids) <> (select count(distinct x) from unnest(p_ids) x) then
    raise exception 'bad_order'; end if;
  perform core.place_photos(pid, p_ids);
end $$;

-- Removing keeps the others in order with no gap. A live profile keeps its minimum (Dating 3, Networking 1).
create or replace function api.remove_photo(p_photo uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := core.require_onboarding(); p core.profiles; left_ids uuid[];
begin
  select pr.* into p from core.profile_media m join core.profiles pr on pr.id = m.profile_id
   where m.id = p_photo and pr.account_id = uid and m.state in ('pending_review','approved');
  if p.id is null then return; end if;
  select array_agg(id order by position) into left_ids from core.profile_media
   where profile_id = p.id and state in ('pending_review','approved') and id <> p_photo;
  if (p.is_visible and (select state from core.accounts where id = uid) = 'active'
      and coalesce(cardinality(left_ids), 0) < core.min_photos(p.intent)) then
    raise exception 'photo_minimum'; end if;
  update core.profile_media set state = 'removed' where id = p_photo;
  if left_ids is not null then perform core.place_photos(p.id, left_ids); end if;
end $$;

-- ---------------------------------------------------------------- the card others see
-- One builder for the card, so the preview is exactly what others get (profile_card uses it too).
-- Photos follow the same rule as for others: approved, or waiting for review at a test airport.
create or replace function social.card_json(p core.profiles, matched boolean, ap uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'profile_id', p.id, 'intent', p.intent, 'first_name', p.first_name, 'matched', matched,
    'age', case when p.intent = 'dating' then extract(year from age(a.birth_date))::int end,
    'headline', p.headline, 'home_city', p.home_city, 'verified', a.is_selfie_verified,
    'zone_code', z.code, 'zone_label', z.label, 'side', s.side,
    'free_label', case when s.id is not null then trip.free_label(s.free_until) end,
    'role_title', p.role_title, 'industry', p.industry,
    'company', case when p.show_company then p.company_name end,
    'can_help_with', p.can_help_with, 'looking_for', p.looking_for,
    'photos', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'key', m.storage_key, 'version', m.version) order by m.position)
                        from core.profile_media m where m.profile_id = p.id and core.media_is_shown(m.state, ap)), '[]'),
    'prompts', coalesce((select jsonb_agg(jsonb_build_object('id', pp.id, 'version', pp.version, 'label', pc.text, 'answer', pp.answer) order by pp.position)
                         from core.profile_prompts pp join core.prompt_catalogue pc on pc.id = pp.prompt_id where pp.profile_id = p.id), '[]'))
  from core.accounts a
  left join lateral trip.current_session(p.account_id) s on true
  left join geo.zones z on z.id = s.zone_id
  where a.id = p.account_id;
$$;

create or replace function api.profile_card(p_profile uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := core.require_active(); p core.profiles; s trip.sessions; mid uuid;
begin
  if not social.can_see_profile(uid, p_profile) then raise exception 'not_available'; end if;
  select * into p from core.profiles where id = p_profile;
  s := trip.current_session(p.account_id);
  mid := (social.active_match(uid, p.account_id, p.intent)).id;
  return social.card_json(p, mid is not null,
                          coalesce(s.airport_id, (select airport_id from social.matches where id = mid)));
end $$;

create or replace function api.my_card(p_intent core.intent) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := core.require_onboarding(); p core.profiles;
begin
  select * into p from core.profiles where account_id = uid and intent = p_intent;
  if p.id is null then raise exception 'no_profile'; end if;
  return social.card_json(p, false, (trip.current_session(uid)).airport_id);
end $$;

-- ---------------------------------------------------------------- settings
create or replace function api.my_settings() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := core.require_onboarding(); st core.settings; ph text; a core.accounts;
begin
  select * into st from core.settings where account_id = uid;
  if st.account_id is null then st := row(uid, 'system', false, 'default', '24h', 'metric',
      '{"likes":true,"matches":true,"messages":true,"meetups":true,"time":true}'::jsonb)::core.settings; end if;
  select * into a from core.accounts where id = uid;
  execute 'select phone from auth.users where id = $1' into ph using uid;   -- late-bound, as in core.phone_hash
  return jsonb_build_object(
    'reduced_motion', st.reduced_motion, 'time_format', st.time_format, 'notify', st.notify,
    -- only the country code and the last 3 digits
    'phone', case when ph is not null then '+' || left(ph, length(ph) - 10) || ' ••••• ••' || right(ph, 3) end,
    'selfie_verified', a.is_selfie_verified,
    'verified_only', coalesce((select bool_or(verified_only_visibility) from core.profiles where account_id = uid), false),
    'profiles', coalesce((select jsonb_agg(jsonb_build_object('intent', intent, 'visible', is_visible) order by intent)
                          from core.profiles where account_id = uid), '[]'));
end $$;

-- p: any of reduced_motion, time_format, notify (a partial map of the five kinds).
create or replace function api.save_settings(p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := core.require_onboarding();
begin
  if p ? 'time_format' and p->>'time_format' not in ('24h', '12h') then raise exception 'bad_setting'; end if;
  if p ? 'reduced_motion' and jsonb_typeof(p->'reduced_motion') <> 'boolean' then raise exception 'bad_setting'; end if;
  if p ? 'notify' and (jsonb_typeof(p->'notify') <> 'object' or exists (
       select 1 from jsonb_each(p->'notify') e
       where e.key not in ('likes','matches','messages','meetups','time') or jsonb_typeof(e.value) <> 'boolean')) then
    raise exception 'bad_setting'; end if;
  insert into core.settings (account_id) values (uid) on conflict do nothing;
  update core.settings set
    reduced_motion = coalesce((p->>'reduced_motion')::boolean, reduced_motion),
    time_format = coalesce(p->>'time_format', time_format),
    notify = notify || coalesce(p->'notify', '{}')
  where account_id = uid;
end $$;

-- "Show me in Dating / Networking". Turning one back on needs what going live needed.
create or replace function api.set_visible(p_intent core.intent, p_visible boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := core.require_onboarding(); p core.profiles;
begin
  select * into p from core.profiles where account_id = uid and intent = p_intent;
  if p.id is null then raise exception 'no_profile'; end if;
  if p_visible and not core.profile_ready(p) then
    raise exception 'profile_incomplete'; end if;
  update core.profiles set is_visible = p_visible, updated_at = now() where id = p.id;
  -- A hidden profile leaves this trip too (so its deck closes), and comes back when shown again.
  update trip.sessions set live_intents = case
      when p_visible then (select array_agg(distinct i) from unnest(live_intents || p_intent) i)
      else array_remove(live_intents, p_intent) end
   where id = (trip.current_session(uid)).id;
end $$;

-- Liking someone needs your own profile for that mode to be visible, or they could never see the like.
create or replace function api.send_like(
  p_to_profile uuid, p_kind social.like_kind, p_item uuid, p_item_version int,
  p_note text, p_purpose text, p_idem uuid)
returns table (like_id uuid, match_id uuid)
language plpgsql security definer set search_path = '' as $$
declare uid uuid := core.require_active(); me trip.sessions; tp core.profiles; fp core.profiles;
        back social.likes; lid uuid; mid uuid; them trip.sessions;
begin
  me := trip.live_session(uid);
  if me.id is null then raise exception 'no_live_session'; end if;
  select * into tp from core.profiles where id = p_to_profile;
  select * into fp from core.profiles where account_id = uid and intent = tp.intent;
  if fp.id is null or tp.id is null then raise exception 'no_profile_for_intent'; end if;
  if not fp.is_visible then raise exception 'profile_hidden'; end if;   -- nobody could see the like
  perform social.lock_pair(uid, tp.account_id);
  if social.is_blocked(uid, tp.account_id) then raise exception 'not_available'; end if;
  them := trip.live_session(tp.account_id);
  if them.id is null or them.terminal_id <> me.terminal_id or them.pax_area <> me.pax_area then raise exception 'not_available'; end if;
  if (select count(*) from social.likes where from_profile = fp.id and created_at > now() - interval '1 day') >= 50 then
    raise exception 'daily_like_cap'; end if;

  -- idempotent replay
  select id into lid from social.likes where from_profile = fp.id and idempotency_key = p_idem;
  if lid is not null then
    return query select lid, (select m.id from social.matches m where m.intent = tp.intent
                                and m.account_lo = least(uid,tp.account_id) and m.account_hi = greatest(uid,tp.account_id));
    return;
  end if;

  insert into social.likes (from_profile, to_profile, intent, kind, target_item_id, target_item_version,
                            note, purpose, from_session, expires_at, idempotency_key)
  values (fp.id, tp.id, tp.intent, p_kind, p_item, p_item_version, left(p_note, 200), p_purpose, me.id,
          least(me.free_until, them.free_until), p_idem)
  on conflict (from_profile, to_profile, intent) do update set state = 'pending', note = excluded.note,
          expires_at = excluded.expires_at, idempotency_key = excluded.idempotency_key,
          -- a like re-used on a later trip belongs to that trip (else the expiry job ends it again at once)
          kind = excluded.kind, target_item_id = excluded.target_item_id, target_item_version = excluded.target_item_version,
          purpose = excluded.purpose, from_session = excluded.from_session, created_at = now()
  returning id into lid;
  insert into social.swipes (session_id, target_profile_id, action) values (me.id, tp.id, 'like')
  on conflict do nothing;

  select * into back from social.likes
   where from_profile = tp.id and to_profile = fp.id and state = 'pending' and expires_at > now() for update;
  if back.id is not null then
    insert into social.matches (account_lo, account_hi, intent, airport_id, context)
    values (least(uid, tp.account_id), greatest(uid, tp.account_id), tp.intent, me.airport_id,
            jsonb_build_object('a_like', lid, 'b_like', back.id))
    on conflict (account_lo, account_hi, intent) do update set state = 'active', ended_at = null
    returning id into mid;
    update social.likes set state = 'matched' where id in (lid, back.id);
    insert into social.match_reads (match_id, account_id) values (mid, uid), (mid, tp.account_id) on conflict do nothing;
    insert into ops.outbox (topic, dedupe_key, payload)
    values ('push.match', 'match:'||mid, jsonb_build_object('match_id', mid, 'to', array[uid, tp.account_id]));
  else
    insert into ops.outbox (topic, dedupe_key, payload)
    values ('push.like', 'like:'||lid||':'||p_idem, jsonb_build_object('to', tp.account_id, 'intent', tp.intent));
  end if;
  return query select lid, mid;
end $$;

-- "Who can see me": everyone in my zone, or verified travellers only (both profiles).
create or replace function api.set_verified_only(p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update core.profiles set verified_only_visibility = coalesce(p_on, false), updated_at = now()
   where account_id = core.require_onboarding();
end $$;

-- ---------------------------------------------------------------- grants
revoke all on function core.completeness(core.profiles), core.min_photos(core.intent), core.profile_ready(core.profiles), core.profiles_completeness(), core.touch_profiles(),
  core.place_photos(uuid, uuid[]), social.card_json(core.profiles, boolean, uuid) from public, anon, authenticated;
revoke all on function api.my_profile(core.intent), api.save_basics(core.intent, text, text, text[], core.gender[], int, int),
  api.save_prompts(core.intent, jsonb), api.reorder_photos(core.intent, uuid[]), api.remove_photo(uuid),
  api.profile_card(uuid), api.my_card(core.intent), api.my_settings(), api.save_settings(jsonb),
  api.set_visible(core.intent, boolean), api.set_verified_only(boolean) from public, anon;
grant execute on function api.my_profile(core.intent), api.save_basics(core.intent, text, text, text[], core.gender[], int, int),
  api.save_prompts(core.intent, jsonb), api.reorder_photos(core.intent, uuid[]), api.remove_photo(uuid),
  api.profile_card(uuid), api.my_card(core.intent), api.my_settings(), api.save_settings(jsonb),
  api.set_visible(core.intent, boolean), api.set_verified_only(boolean) to authenticated;
