-- Hopover · discovery (HOP-050 deck, HOP-051 profile view, HOP-060 likes, HOP-090 block)
--
-- api.send_like, api.pass and api.block already exist (migration 0002). This adds what the screens need:
-- * social.can_view_profile: one rule for "may this person see that profile right now", used by the
--   profile view and the photo storage policy (the deck keeps its own query, with the same rules).
-- * api.discover again, now returning the card's main photo, one prompt and networking details.
-- * api.profile_card: the full profile for the profile view.
-- * A storage policy so you can open someone's photos only while you could see them in the deck.
-- * api.reverify: keeps your trip fresh while the deck is open (the deck needs a location check
--   from the last 20 minutes). A first slice of HOP-046.
--
-- Photos: nothing approves photos yet (moderation is HOP-024). Other people only see approved photos,
-- except at test airports, where photos still waiting for review are shown so the app can be tried.

-- ---------------------------------------------------------------- helpers (private)
create or replace function trip.free_label(until timestamptz) returns text
language sql stable set search_path = '' as $$
  select case when until - now() < interval '20 minutes' then 'leaving soon'
              when until - now() < interval '50 minutes' then '~' || (round(extract(epoch from until - now())/900)*15)::int || ' min'
              else '~' || trim_scale(round((extract(epoch from until - now())/3600)::numeric * 2) / 2) || ' h' end;
$$;

create or replace function core.media_is_shown(state core.media_state, airport uuid) returns boolean
language sql stable set search_path = '' as $$
  select state = 'approved' or (state = 'pending_review' and coalesce((select is_test from geo.airports where id = airport), false));
$$;

-- May `viewer` see profile `pid` right now? Both live (not hidden) in the same terminal side and area,
-- the profile's intent live for both, not blocked either way, and dating preferences match both ways.
create or replace function social.can_view_profile(viewer uuid, pid uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare me trip.sessions; them trip.sessions; p core.profiles; mp core.profiles; myage int; theirage int; myver boolean;
begin
  if viewer is null then return false; end if;
  select * into p from core.profiles where id = pid;
  if p.id is null or p.account_id = viewer or not p.is_visible then return false; end if;
  if not exists (select 1 from core.accounts where id = p.account_id and state = 'active') then return false; end if;
  me := trip.live_session(viewer);
  them := trip.live_session(p.account_id);
  if me.id is null or them.id is null then return false; end if;
  if me.terminal_id <> them.terminal_id or me.side <> them.side or me.pax_area <> them.pax_area then return false; end if;
  if not (p.intent = any(me.live_intents) and p.intent = any(them.live_intents)) then return false; end if;
  if social.is_blocked(viewer, p.account_id) then return false; end if;
  select * into mp from core.profiles where account_id = viewer and intent = p.intent;
  if mp.id is null then return false; end if;
  select extract(year from age(birth_date))::int, is_selfie_verified into myage, myver from core.accounts where id = viewer;
  if p.verified_only_visibility and not myver then return false; end if;
  if p.intent = 'dating' then
    select extract(year from age(birth_date))::int into theirage from core.accounts where id = p.account_id;
    if not ((mp.show_me is null or p.gender = any(mp.show_me)) and (p.show_me is null or mp.gender = any(p.show_me))
            and theirage between coalesce(mp.age_min, 18) and coalesce(mp.age_max, 99)
            and myage between coalesce(p.age_min, 18) and coalesce(p.age_max, 99)) then return false; end if;
  end if;
  return true;
end $$;

-- Storage policy check: is this photo key one the caller may open?
create or replace function social.can_view_photo(key text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from core.profile_media m
    join core.profiles p on p.id = m.profile_id
    join trip.sessions s on s.account_id = p.account_id and s.state = 'active'
    where m.storage_key = key and core.media_is_shown(m.state, s.airport_id)
      and social.can_view_profile(auth.uid(), m.profile_id));
$$;

-- ---------------------------------------------------------------- deck (HOP-050)
drop function if exists api.discover(core.intent, int);
create function api.discover(p_intent core.intent, p_limit int default 20)
returns table (profile_id uuid, first_name text, age int, headline text, verified boolean,
               zone_code text, overlap_min int, free_label text, score real,
               main_photo text, photo_count int, role_title text, industry text,
               prompt_label text, prompt_answer text)
language plpgsql security definer set search_path = '' as $$
declare uid uuid := core.require_active(); me trip.sessions; mp core.profiles; myage int;
begin
  me := trip.live_session(uid);
  if me.id is null then raise exception 'no_live_session'; end if;
  if not (p_intent = any(me.live_intents)) then raise exception 'intent_not_live'; end if;
  select * into mp from core.profiles where account_id = uid and intent = p_intent;
  if mp.id is null then raise exception 'no_profile_for_intent'; end if;
  select extract(year from age(birth_date))::int into myage from core.accounts where id = uid;

  return query
  with cand as (
    select p.id pid, p.first_name, p.headline, a.is_selfie_verified ver, s.zone_id, s.free_until, p.account_id,
           extract(year from age(a.birth_date))::int cage, p.gender, p.show_me, p.age_min, p.age_max,
           p.verified_only_visibility, p.completeness, s.verified_at, s.airport_id, p.role_title, p.industry
    from trip.sessions s
    join core.accounts a on a.id = s.account_id and a.state = 'active'
    join core.profiles p on p.account_id = s.account_id and p.intent = p_intent and p.is_visible
    where s.terminal_id = me.terminal_id and s.side = me.side and s.pax_area = me.pax_area and s.state = 'active'
      and p_intent = any(s.live_intents)
      and s.free_until > now() + interval '10 minutes' and s.hard_expires_at > now()
      and s.verified_at > now() - interval '20 minutes'
      and s.account_id <> uid
      and not social.is_blocked(uid, s.account_id)
      and not exists (select 1 from social.swipes w where w.session_id = me.id and w.target_profile_id = p.id)
      and not exists (select 1 from social.matches m where m.intent = p_intent
                        and m.account_lo = least(uid, s.account_id) and m.account_hi = greatest(uid, s.account_id))
  )
  select c.pid, c.first_name,
         case when p_intent = 'dating' then c.cage end,
         c.headline, c.ver, z.code,
         (extract(epoch from (least(c.free_until, me.free_until) - now())) / 60)::int,
         trip.free_label(c.free_until),
         ( 1.0
           + case when c.zone_id = me.zone_id then 0.6 else 0 end
           + least(extract(epoch from (least(c.free_until, me.free_until) - now())) / 3600, 2) * 0.5
           + case when c.ver then 0.3 else 0 end
           + c.completeness / 200.0
           + case when exists (select 1 from social.likes l where l.from_profile = c.pid and l.to_profile = mp.id and l.state = 'pending') then 0.8 else 0 end
         )::real,
         ph.storage_key, coalesce(ph.n, 0)::int, c.role_title, c.industry, pr.label, pr.answer
  from cand c
  join geo.zones z on z.id = c.zone_id
  left join lateral (
    select (array_agg(m.storage_key order by m.position))[1] storage_key, count(*) n
    from core.profile_media m where m.profile_id = c.pid and core.media_is_shown(m.state, c.airport_id)
  ) ph on true
  left join lateral (
    select pc.text label, pp.answer from core.profile_prompts pp join core.prompt_catalogue pc on pc.id = pp.prompt_id
    where pp.profile_id = c.pid order by pp.position limit 1
  ) pr on true
  where (p_intent = 'networking' or (
           (mp.show_me is null or c.gender = any(mp.show_me)) and (c.show_me is null or mp.gender = any(c.show_me))
           and c.cage between coalesce(mp.age_min,18) and coalesce(mp.age_max,99)
           and myage between coalesce(c.age_min,18) and coalesce(c.age_max,99)))
    and (not c.verified_only_visibility or (select is_selfie_verified from core.accounts where id = uid))
  order by 9 desc, c.verified_at desc        -- never ordered by distance
  limit least(p_limit, 30);
end $$;

-- ---------------------------------------------------------------- profile view (HOP-051)
create or replace function api.profile_card(p_profile uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := core.require_active(); p core.profiles; a core.accounts; s trip.sessions; z geo.zones;
begin
  if not social.can_view_profile(uid, p_profile) then raise exception 'not_available'; end if;
  select * into p from core.profiles where id = p_profile;
  select * into a from core.accounts where id = p.account_id;
  s := trip.live_session(p.account_id);
  select * into z from geo.zones where id = s.zone_id;
  return jsonb_build_object(
    'profile_id', p.id, 'intent', p.intent, 'first_name', p.first_name,
    'age', case when p.intent = 'dating' then extract(year from age(a.birth_date))::int end,
    'headline', p.headline, 'home_city', p.home_city, 'verified', a.is_selfie_verified,
    'zone_code', z.code, 'zone_label', z.label, 'side', s.side, 'free_label', trip.free_label(s.free_until),
    'role_title', p.role_title, 'industry', p.industry,
    'company', case when p.show_company then p.company_name end,
    'can_help_with', p.can_help_with, 'looking_for', p.looking_for,
    'photos', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'key', m.storage_key, 'version', m.version) order by m.position)
                        from core.profile_media m where m.profile_id = p.id and core.media_is_shown(m.state, s.airport_id)), '[]'),
    'prompts', coalesce((select jsonb_agg(jsonb_build_object('id', pp.id, 'version', pp.version, 'label', pc.text, 'answer', pp.answer) order by pp.position)
                         from core.profile_prompts pp join core.prompt_catalogue pc on pc.id = pp.prompt_id where pp.profile_id = p.id), '[]'));
end $$;

-- ---------------------------------------------------------------- keep the trip fresh (part of HOP-046)
-- Returns false if the fix is no longer inside the trip's terminal; the app then offers to end the trip.
create or replace function api.reverify(p_lat double precision, p_lng double precision, p_accuracy_m real) returns boolean
language plpgsql security definer set search_path = '' as $$
declare uid uuid := core.require_active(); s trip.sessions; pt extensions.geography;
begin
  s := trip.current_session(uid);
  if s.id is null then raise exception 'no_live_session'; end if;
  if p_accuracy_m > 150 then raise exception 'location_inaccurate'; end if;
  pt := extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography;
  if not exists (select 1 from geo.terminals t where t.id = s.terminal_id
                   and extensions.st_dwithin(t.geofence, pt, greatest(p_accuracy_m, 50))) then return false; end if;
  update trip.sessions set verified_at = now(), verify_accuracy_m = p_accuracy_m where id = s.id;
  return true;
end $$;

drop function if exists api.my_session();
create function api.my_session()
returns table (airport_iata text, terminal_code text, terminal_name text, zone_code text, zone_label text,
               free_until timestamptz, live_intents core.intent[], is_test boolean,
               hidden boolean, hidden_at timestamptz, started_at timestamptz,
               flight text, boarding_at timestamptz, verified_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select a.iata::text, t.code, t.name, z.code, z.label, s.free_until, s.live_intents, a.is_test,
         s.state = 'hidden', s.hidden_at, s.created_at,
         case when tp.flight_number is not null then tp.airline_iata || ' ' || tp.flight_number end, tp.boarding_at,
         s.verified_at
  from trip.sessions s
  join geo.terminals t on t.id = s.terminal_id
  join geo.airports a on a.id = s.airport_id
  join geo.zones z on z.id = s.zone_id
  left join trip.travel_private tp on tp.session_id = s.id
  where s.account_id = auth.uid() and s.state in ('active', 'hidden')
    and s.free_until > now() and s.hard_expires_at > now();
$$;

-- ---------------------------------------------------------------- photo storage: visible photos
do $$ begin
  if to_regclass('storage.objects') is null or to_regclass('storage.buckets') is null then
    raise notice 'storage not present, skipping policy'; return; end if;
  execute $p$create policy "visible photos: read" on storage.objects for select to authenticated
    using (bucket_id = 'profile-photos' and social.can_view_photo(name))$p$;
end $$;

-- ---------------------------------------------------------------- grants
-- USAGE on social, like core and safety in 0003: api.send_like takes a social.like_kind, and the storage
-- policy calls social.can_view_photo. Its tables stay closed (no grants).
grant usage on schema social to authenticated;
revoke all on function trip.free_label(timestamptz), core.media_is_shown(core.media_state, uuid),
  social.can_view_profile(uuid, uuid) from public, anon, authenticated;
-- The storage policy runs as the caller, so this one check is callable; it only answers yes or no.
revoke all on function social.can_view_photo(text) from public, anon;
grant execute on function social.can_view_photo(text) to authenticated;
revoke all on function api.discover(core.intent, int), api.profile_card(uuid),
  api.reverify(double precision, double precision, real), api.my_session() from public, anon;
grant execute on function api.discover(core.intent, int), api.profile_card(uuid),
  api.reverify(double precision, double precision, real), api.my_session() to authenticated;
