-- Hopover · staff console part 2: support lookup (HOP-144), complaints with legal deadlines (HOP-146),
-- airports, zones and venues editor (HOP-142). Plan: docs/plans/11-staff-console.md (PR #14).

-- "+91 ••••• ••210": country code and the last 3 digits only.
create or replace function core.mask_phone(ph text) returns text language sql immutable as $$
  select case when ph is null then null else '+' || left(ph, greatest(length(ph) - 10, 1)) || ' ••••• ••' || right(ph, 3) end;
$$;

-- ---------------------------------------------------------------- support lookup (HOP-144)
create index if not exists accounts_short_ref on core.accounts (core.short_ref(id));
-- Find an account by its full phone number (any format) or its short ref ("#8B7C"). Never by name, so
-- staff can't browse. Each search is logged, with the account(s) found.
create or replace function staff.lookup(p_query text)
returns table (account_id uuid, ref text, first_name text, phone text, state core.account_state, joined timestamptz)
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := core.require_staff(array['support','moderator']::ops.staff_role[]);
        digits text := regexp_replace(coalesce(p_query, ''), '\D', '', 'g');
        ref text := upper(btrim(coalesce(p_query, ''), ' #'));
        scope uuid[] := core.staff_airports(uid);
begin
  if char_length(digits) < 10 and char_length(ref) <> 4 then raise exception 'lookup_too_short'; end if;
  if char_length(digits) = 10 then digits := '91' || digits; end if;   -- an Indian number typed without +91
  if char_length(digits) >= 10 then
    return query
      select a.id, core.short_ref(a.id), a.first_name, core.mask_phone(u.phone), a.state, a.created_at
      from auth.users u join core.accounts a on a.id = u.id
      where u.phone = digits and core.in_scope(scope, a.id) limit 5;
  else
    return query
      select a.id, core.short_ref(a.id), a.first_name, core.mask_phone(u.phone), a.state, a.created_at
      from core.accounts a join auth.users u on u.id = a.id
      where core.short_ref(a.id) = '#' || ref and core.in_scope(scope, a.id) limit 5;
  end if;
  perform core.staff_audit(uid, 'account_lookup', 'lookup', null, jsonb_build_object('by', case when char_length(digits) >= 10 then 'phone' else 'ref' end));
end $$;

-- One account for support: state, profiles, trips, safety history. Never chats or exact places.
create or replace function staff.account(p_account uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := core.require_staff(array['support','moderator']::ops.staff_role[]); a core.accounts; ph text;
begin
  select * into a from core.accounts where id = p_account;
  if a.id is null or not core.in_scope(core.staff_airports(uid), a.id) then raise exception 'no_account'; end if;
  select phone into ph from auth.users where id = a.id;
  perform core.staff_audit(uid, 'account_viewed', 'account:' || a.id);
  return jsonb_build_object(
    'account_id', a.id, 'ref', core.short_ref(a.id), 'first_name', a.first_name, 'phone', core.mask_phone(ph),
    'state', a.state, 'on_hold', a.safety_hold_at is not null, 'verified', a.is_selfie_verified,
    'age', extract(year from age(a.birth_date))::int, 'joined', a.created_at, 'deletion_requested_at', a.deletion_requested_at,
    'house_rules_version', a.house_rules_version,
    'profiles', coalesce((select jsonb_agg(jsonb_build_object('intent', p.intent, 'visible', p.is_visible, 'completeness', p.completeness,
                            'photos', (select count(*) from core.profile_media m where m.profile_id = p.id and m.state in ('approved','pending_review'))))
                          from core.profiles p where p.account_id = a.id), '[]'),
    'trips', coalesce((select jsonb_agg(jsonb_build_object('airport', ap.iata, 'terminal', t.code, 'at', s.created_at, 'state', s.state) order by s.created_at desc)
                       from (select * from trip.sessions where account_id = a.id order by created_at desc limit 10) s
                       join geo.airports ap on ap.id = s.airport_id join geo.terminals t on t.id = s.terminal_id), '[]'),
    'matches', (select count(*) from social.matches m where a.id in (m.account_lo, m.account_hi)),
    'reports_about', (select count(*) from safety.reports r where r.subject_ref = a.id),
    'reports_made', (select count(*) from safety.reports r where r.reporter_id = a.id),
    'actions', coalesce((select jsonb_agg(jsonb_build_object('at', x.created_at, 'kind', x.kind, 'until', x.until, 'reason', x.reason) order by x.created_at desc)
                         from safety.actions x where x.subject_ref = a.id), '[]'),
    'open_cases', coalesce((select jsonb_agg(c.id) from safety.cases c where c.subject_ref = a.id and c.state in ('open','in_review','escalated')), '[]'),
    'requests', coalesce((select jsonb_agg(jsonb_build_object('kind', r.kind, 'state', r.state, 'at', r.created_at) order by r.created_at desc)
                          from ops.data_requests r where r.account_id = a.id), '[]'));
end $$;

-- ---------------------------------------------------------------- complaints (HOP-146)
-- A formal complaint to the grievance officer. Acknowledge within 24 h; act within 2 h (intimate images
-- or impersonation), 36 h (unlawful content) or 7 days (anything else), set by the table's trigger.
-- Travellers file from the app or the website (the form comes with the legal pages); contact is how to
-- reply, which may be an email or a phone number.
create or replace function api.file_grievance(p_kind text, p_details text, p_contact text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := core.require_safety_caller(); gid uuid;
begin
  if p_kind not in ('intimate_or_impersonation', 'unlawful_content', 'other') then raise exception 'bad_kind'; end if;
  if char_length(btrim(coalesce(p_details, ''))) not between 10 and 4000 then raise exception 'bad_details'; end if;
  if char_length(btrim(coalesce(p_contact, ''))) not between 5 and 200 then raise exception 'bad_contact'; end if;
  if (select count(*) from safety.grievances where account_id = uid and received_at > now() - interval '1 day') >= 5 then
    raise exception 'too_many'; end if;
  insert into safety.grievances (account_id, contact, details, kind) values (uid, btrim(p_contact), btrim(p_details), p_kind)
  returning id into gid;
  insert into ops.outbox (topic, dedupe_key, payload) values ('grievance.received', 'grievance:' || gid, jsonb_build_object('id', gid));
  return gid;
end $$;

-- tab: open (not resolved), resolved. Most urgent first: the earliest deadline still to meet.
create or replace function staff.grievances(p_tab text default 'open')
returns table (id uuid, kind text, received_at timestamptz, acknowledge_by timestamptz, act_by timestamptz,
               acknowledged_at timestamptz, resolved_at timestamptz, outcome text, account_ref text, preview text)
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := core.require_staff(array['support']::ops.staff_role[]);
begin
  return query
    select g.id, g.kind, g.received_at, g.acknowledge_by, g.act_by, g.acknowledged_at, g.resolved_at, g.outcome,
           core.short_ref(g.account_id), left(g.details, 140)
    from safety.grievances g
    where case when p_tab = 'resolved' then g.resolved_at is not null else g.resolved_at is null end
    order by case when p_tab = 'resolved' then null
                  else least(case when g.acknowledged_at is null then g.acknowledge_by end, g.act_by) end,
             g.resolved_at desc nulls last
    limit 200;
end $$;

-- The whole complaint, including how to reply. Opening it is logged.
create or replace function staff.grievance(p_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := core.require_staff(array['support']::ops.staff_role[]); g safety.grievances;
begin
  select * into g from safety.grievances where id = p_id;
  if g.id is null then raise exception 'no_grievance'; end if;
  perform core.staff_audit(uid, 'grievance_viewed', 'grievance:' || g.id);
  return to_jsonb(g) - 'account_id' || jsonb_build_object(
    'account_id', g.account_id, 'account_ref', core.short_ref(g.account_id),
    'trail', coalesce((select jsonb_agg(jsonb_build_object('at', e.created_at, 'what', core.staff_name(substr(e.actor, 7)::uuid) || ' · ' ||
                         replace(e.action, '_', ' ') || coalesce(' · ' || e.reason, '')) order by e.created_at)
                       from ops.audit_events e where e.target = 'grievance:' || g.id and e.action <> 'grievance_viewed'), '[]'));
end $$;

create or replace function staff.acknowledge_grievance(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := core.require_staff(array['support']::ops.staff_role[]);
begin
  update safety.grievances set acknowledged_at = now() where id = p_id and acknowledged_at is null;
  if not found then raise exception 'already_acknowledged'; end if;
  insert into ops.outbox (topic, dedupe_key, payload) values ('grievance.acknowledged', 'grievance-ack:' || p_id, jsonb_build_object('id', p_id));
  perform core.staff_audit(uid, 'grievance_acknowledged', 'grievance:' || p_id);
end $$;

-- Closes it with the outcome told to the person (required). Acknowledges it too if that was missed.
create or replace function staff.resolve_grievance(p_id uuid, p_outcome text) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := core.require_staff(array['support']::ops.staff_role[]); why text := btrim(coalesce(p_outcome, ''));
begin
  if char_length(why) < 10 then raise exception 'outcome_required'; end if;
  update safety.grievances set resolved_at = now(), outcome = left(why, 2000), acknowledged_at = coalesce(acknowledged_at, now())
   where id = p_id and resolved_at is null;
  if not found then raise exception 'already_resolved'; end if;
  insert into ops.outbox (topic, dedupe_key, payload) values ('grievance.resolved', 'grievance-done:' || p_id, jsonb_build_object('id', p_id));
  perform core.staff_audit(uid, 'grievance_resolved', 'grievance:' || p_id, why);
end $$;

-- ---------------------------------------------------------------- places (HOP-142)
-- Airports, terminals, zones and venues with their weekly hours and closures, for the editor.
create or replace function staff.places() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := core.require_staff(array['operations']::ops.staff_role[]); scope uuid[] := core.staff_airports(uid);
begin
  return coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'iata', a.iata, 'name', a.name, 'tz', a.tz, 'is_test', a.is_test,
    'terminals', (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'code', t.code, 'name', t.name,
      'zones', (select coalesce(jsonb_agg(jsonb_build_object('id', z.id, 'code', z.code, 'label', z.label, 'side', z.side, 'pax_area', z.pax_area,
        'venues', (select coalesce(jsonb_agg(jsonb_build_object('id', v.id, 'name', v.name, 'category', v.category, 'landmark', v.landmark,
            'walk', v.walk_minutes_in_zone, 'min_age', v.min_age, 'public', v.is_public, 'meetups', v.is_meetup_eligible, 'active', v.is_active,
            'hours', (select coalesce(jsonb_agg(jsonb_build_object('dow', h.dow, 'opens', to_char(h.opens, 'HH24:MI'), 'closes', to_char(h.closes, 'HH24:MI'))
                                       order by h.dow, h.opens), '[]') from geo.venue_hours h where h.venue_id = v.id),
            'closures', (select coalesce(jsonb_agg(jsonb_build_object('from', lower(c.during), 'to', upper(c.during), 'reason', c.reason) order by lower(c.during)), '[]')
                         from geo.venue_closures c where c.venue_id = v.id and upper(c.during) > now()))
          order by v.name), '[]') from geo.venues v where v.zone_id = z.id))
        order by z.sort, z.code), '[]') from geo.zones z where z.terminal_id = t.id))
      order by t.code), '[]') from geo.terminals t where t.airport_id = a.id))
    order by a.iata) from geo.airports a where scope is null or a.id = any(scope)), '[]');
end $$;

create or replace function core.require_zone(uid uuid, p_zone uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
declare scope uuid[] := core.staff_airports(uid);
begin
  if not exists (select 1 from geo.zones z join geo.terminals t on t.id = z.terminal_id
                 where z.id = p_zone and (scope is null or t.airport_id = any(scope))) then raise exception 'no_zone'; end if;
end $$;

-- p: id (absent = new), zone_id, name, category, landmark, walk, min_age, public, meetups, active.
create or replace function staff.save_venue(p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := core.require_staff(array['operations']::ops.staff_role[]); vid uuid := nullif(p->>'id', '')::uuid;
        zid uuid := (p->>'zone_id')::uuid; nm text := btrim(coalesce(p->>'name', ''));
begin
  perform core.require_zone(uid, zid);
  if vid is not null then perform core.require_zone(uid, (select zone_id from geo.venues where id = vid)); end if;
  if char_length(nm) not between 2 and 60 then raise exception 'bad_name'; end if;
  if coalesce((p->>'walk')::int, 2) not between 0 and 30 then raise exception 'bad_walk'; end if;
  if coalesce((p->>'min_age')::int, 0) not in (0, 18, 21, 25) then raise exception 'bad_min_age'; end if;
  if vid is null then
    insert into geo.venues (zone_id, name, category, landmark, walk_minutes_in_zone, min_age, is_public, is_meetup_eligible, is_active)
    values (zid, nm, (p->>'category')::geo.venue_category, nullif(btrim(p->>'landmark'), ''), coalesce((p->>'walk')::smallint, 2),
            coalesce((p->>'min_age')::smallint, 0), coalesce((p->>'public')::boolean, true), coalesce((p->>'meetups')::boolean, true),
            coalesce((p->>'active')::boolean, true))
    returning id into vid;
  else
    update geo.venues set zone_id = zid, name = nm, category = (p->>'category')::geo.venue_category, landmark = nullif(btrim(p->>'landmark'), ''),
           walk_minutes_in_zone = coalesce((p->>'walk')::smallint, walk_minutes_in_zone), min_age = coalesce((p->>'min_age')::smallint, min_age),
           is_public = coalesce((p->>'public')::boolean, is_public), is_meetup_eligible = coalesce((p->>'meetups')::boolean, is_meetup_eligible),
           is_active = coalesce((p->>'active')::boolean, is_active), updated_at = now()
     where id = vid;
  end if;
  perform core.staff_audit(uid, 'venue_saved', 'venue:' || vid, null, p - 'id');
  return vid;
end $$;

-- Replaces a venue's weekly hours: [{"dow":0-6,"opens":"07:00","closes":"23:00"}, …]; closes before opens = past midnight.
create or replace function staff.save_hours(p_venue uuid, p_hours jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := core.require_staff(array['operations']::ops.staff_role[]);
begin
  perform core.require_zone(uid, (select zone_id from geo.venues where id = p_venue));
  if jsonb_typeof(p_hours) <> 'array' or exists (select 1 from jsonb_array_elements(p_hours) h
       where (h->>'dow')::int not between 0 and 6 or (h->>'opens') !~ '^\d{2}:\d{2}$' or (h->>'closes') !~ '^\d{2}:\d{2}$'
          or h->>'opens' = h->>'closes') then
    raise exception 'bad_hours'; end if;
  if (select count(*) from jsonb_array_elements(p_hours)) <> (select count(distinct (h->>'dow', h->>'opens')) from jsonb_array_elements(p_hours) h) then
    raise exception 'duplicate_hours'; end if;
  delete from geo.venue_hours where venue_id = p_venue;
  insert into geo.venue_hours (venue_id, dow, opens, closes)
  select p_venue, (h->>'dow')::smallint, (h->>'opens')::time, (h->>'closes')::time from jsonb_array_elements(p_hours) h;
  perform core.staff_audit(uid, 'venue_hours_saved', 'venue:' || p_venue, null, jsonb_build_object('rows', jsonb_array_length(p_hours)));
end $$;

-- A one-off closure (works, a private event). Meetups aren't suggested there during it. The times are
-- the airport's local time, whatever time zone the staff member is in.
create or replace function staff.close_venue(p_venue uuid, p_from_local timestamp, p_to_local timestamp, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := core.require_staff(array['operations']::ops.staff_role[]); tz text; p_from timestamptz; p_to timestamptz;
begin
  perform core.require_zone(uid, (select zone_id from geo.venues where id = p_venue));
  select a.tz into tz from geo.venues v join geo.zones z on z.id = v.zone_id join geo.terminals t on t.id = z.terminal_id
    join geo.airports a on a.id = t.airport_id where v.id = p_venue;
  p_from := p_from_local at time zone tz; p_to := p_to_local at time zone tz;
  if p_to is null or p_from is null or p_to <= p_from or p_to < now() or p_to - p_from > interval '90 days' then raise exception 'bad_closure'; end if;
  insert into geo.venue_closures (venue_id, during, reason) values (p_venue, tstzrange(p_from, p_to), nullif(btrim(p_reason), ''));
  perform core.staff_audit(uid, 'venue_closed', 'venue:' || p_venue, nullif(btrim(p_reason), ''),
                           jsonb_build_object('from', p_from, 'to', p_to));
exception when exclusion_violation then raise exception 'closure_overlaps';
end $$;

-- A zone's label ("Cafés", "Pier B") as travellers see it when they pick their zone.
create or replace function staff.save_zone_label(p_zone uuid, p_label text) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := core.require_staff(array['operations']::ops.staff_role[]);
begin
  perform core.require_zone(uid, p_zone);
  if char_length(btrim(coalesce(p_label, ''))) not between 1 and 40 then raise exception 'bad_label'; end if;
  update geo.zones set label = btrim(p_label) where id = p_zone;
  perform core.staff_audit(uid, 'zone_label_saved', 'zone:' || p_zone, null, jsonb_build_object('label', btrim(p_label)));
end $$;

-- ---------------------------------------------------------------- grants
revoke all on function core.mask_phone(text), core.require_zone(uuid, uuid) from public, anon, authenticated;
revoke all on function api.file_grievance(text, text, text) from public, anon;
grant execute on function api.file_grievance(text, text, text) to authenticated;
revoke all on function staff.lookup(text), staff.account(uuid), staff.grievances(text), staff.grievance(uuid),
  staff.acknowledge_grievance(uuid), staff.resolve_grievance(uuid, text), staff.places(), staff.save_venue(jsonb),
  staff.save_hours(uuid, jsonb), staff.close_venue(uuid, timestamp, timestamp, text), staff.save_zone_label(uuid, text) from public, anon;
grant execute on function staff.lookup(text), staff.account(uuid), staff.grievances(text), staff.grievance(uuid),
  staff.acknowledge_grievance(uuid), staff.resolve_grievance(uuid, text), staff.places(), staff.save_venue(jsonb),
  staff.save_hours(uuid, jsonb), staff.close_venue(uuid, timestamp, timestamp, text), staff.save_zone_label(uuid, text) to authenticated;
