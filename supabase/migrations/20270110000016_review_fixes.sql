-- Plan 13, PR #15: the house rules reminder (HOP-097), the mode switch (HOP-053) and the
-- "when do places open" line for an empty meetup sheet.

-- ---------------------------------------------------------------- house rules reminder
-- Due when the last reminder (or the first acceptance) is more than 90 days old.
create or replace function core.rules_due(a core.accounts) returns boolean
language sql stable set search_path = '' as $$
  select a.state = 'active' and coalesce(a.rules_reminded_at, a.house_rules_accepted_at, '-infinity') < now() - interval '90 days';
$$;

create or replace function api.ack_rules_reminder() returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := core.require_active(); v int;
begin
  update core.accounts set rules_reminded_at = now() where id = uid returning house_rules_version into v;
  insert into ops.audit_events (actor, action, target) values ('user:' || uid, 'house_rules_reminded', 'v' || v);
end $$;

-- me: + rules_due, and whether each profile is ready to go live (otherwise as in migration 0012)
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
    'rules_due', core.rules_due(a),
    'profiles', coalesce((select jsonb_agg(jsonb_build_object(
        'intent', p.intent, 'gender', p.gender, 'show_me', p.show_me,
        'role_title', p.role_title, 'industry', p.industry, 'company_name', p.company_name, 'show_company', p.show_company,
        'can_help_with', p.can_help_with, 'looking_for', p.looking_for,
        'photos', (select count(*) from core.profile_media m where m.profile_id = p.id and m.state in ('pending_review','approved')),
        'prompts', (select count(*) from core.profile_prompts q where q.profile_id = p.id),
        'completeness', p.completeness, 'visible', p.is_visible, 'ready', core.profile_ready(p),
        'main_photo', (select m.storage_key from core.profile_media m where m.profile_id = p.id
                        and m.state in ('pending_review','approved') order by m.position limit 1)) order by p.intent)
      from core.profiles p where p.account_id = a.id), '[]'::jsonb))
  end
  from (select auth.uid() as uid) x left join core.accounts a on a.id = x.uid;
$$;

-- ---------------------------------------------------------------- mode switch
-- Which modes this trip is live in. Only profiles that are complete and shown can go live, and
-- nothing changes while a safety hold keeps the account out of sight.
create or replace function api.set_live_intents(p_intents core.intent[]) returns core.intent[]
language plpgsql security definer set search_path = '' as $$
declare uid uuid := core.require_active(); s trip.sessions; want core.intent[];
begin
  select array_agg(distinct i order by i) into want from unnest(p_intents) i where i is not null;
  if want is null then raise exception 'no_intent'; end if;
  if (select safety_hold_at from core.accounts where id = uid) is not null then raise exception 'on_hold'; end if;
  s := trip.current_session(uid);
  if s.id is null then raise exception 'no_live_session'; end if;
  if exists (select 1 from unnest(want) i
              where not exists (select 1 from core.profiles p
                                 where p.account_id = uid and p.intent = i and p.is_visible and core.profile_ready(p))) then
    raise exception 'profile_incomplete'; end if;
  update trip.sessions set live_intents = want where id = s.id;
  return want;
end $$;

-- ---------------------------------------------------------------- when places open
-- For an empty meetup sheet: of the places the two of you could meet at (social.meetup_fits without
-- the time rules), whether any is open now, and the next opening in the next two local days.
create or replace function api.next_opening(p_match uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := core.require_active(); m social.matches; a trip.sessions; b trip.sessions; tz text;
begin
  m := social.my_match(p_match, uid);
  a := trip.current_session(m.account_lo);
  b := trip.current_session(m.account_hi);
  if a.id is null or b.id is null then return null; end if;
  select ap.tz into tz from geo.airports ap where ap.id = a.airport_id;
  return (
    with places as (
      select ve.id from geo.venues ve join geo.zones z on z.id = ve.zone_id
       where ve.is_active and ve.is_public and ve.is_meetup_eligible
         and z.terminal_id = a.terminal_id and z.terminal_id = b.terminal_id
         and z.side = a.side and z.side = b.side and z.pax_area = a.pax_area and z.pax_area = b.pax_area
         and geo.zone_is_current(z)
         and ve.min_age <= (select min(extract(year from age(birth_date))) from core.accounts where id in (a.account_id, b.account_id)))
    select jsonb_build_object(
      'open_now', coalesce((select bool_or(geo.venue_open_at(p.id, now())) from places p), false),
      'opens_at', (select min(o.at) from places p
                     join geo.venue_hours h on h.venue_id = p.id
                     cross join generate_series(0, 1) d
                     cross join lateral (select (((now() at time zone tz)::date + d) + h.opens) at time zone tz at) o
                    where h.dow = extract(dow from (now() at time zone tz)::date + d) and o.at > now()
                      and geo.venue_open_at(p.id, o.at)),   -- not closed that day
      'tz', tz));
end $$;

revoke all on function core.rules_due(core.accounts) from public, anon, authenticated;
revoke all on function api.ack_rules_reminder(), api.set_live_intents(core.intent[]), api.next_opening(uuid) from public, anon;
grant execute on function api.ack_rules_reminder(), api.set_live_intents(core.intent[]), api.next_opening(uuid) to authenticated;
