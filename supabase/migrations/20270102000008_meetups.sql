-- Hopover · meetups (HOP-080 propose/accept, HOP-081 options and accept rules, HOP-083 safety check-in)
--
-- Plan: docs/plans/06-meetups.md. A meetup lasts 30 minutes. A place fits when it is public, meant for
-- meetups, on both people's side of security, open for the whole meetup, allowed for both ages, and the
-- meetup ends at least 10 minutes before the first of them has to leave (free time already ends by
-- boarding). The server checks this when listing, when suggesting and again when accepting.
-- Each step posts a card into the chat, so both people see it the same way as a message.

-- ---------------------------------------------------------------- places and walking (private)
create or replace function geo.venue_open_at(v uuid, t timestamptz) returns boolean
language sql stable set search_path = '' as $$
  with l as (
    select (t at time zone a.tz) lt from geo.venues ve
    join geo.zones z on z.id = ve.zone_id join geo.terminals te on te.id = z.terminal_id join geo.airports a on a.id = te.airport_id
    where ve.id = v)
  select exists (
    select 1 from geo.venue_hours h, l
    where h.venue_id = v and (
      -- today's opening, including one that runs past midnight
      (h.dow = extract(dow from l.lt) and h.opens <= l.lt::time and (h.closes > l.lt::time or h.closes < h.opens))
      -- yesterday's opening that runs past midnight into today
      or (h.dow = extract(dow from l.lt - interval '1 day') and h.closes < h.opens and l.lt::time < h.closes)))
  and not exists (select 1 from geo.venue_closures c where c.venue_id = v and c.during @> t);
$$;

-- Minutes from a zone to a place: the curated zone-to-zone walk (10 if none is known) plus the walk inside its zone.
create or replace function geo.walk_min(from_zone uuid, v uuid) returns int
language sql stable set search_path = '' as $$
  select (ve.walk_minutes_in_zone + coalesce(
            (select w.minutes from geo.walk_times w where w.from_zone = walk_min.from_zone and w.to_zone = ve.zone_id), 10))::int
  from geo.venues ve where ve.id = v;
$$;

-- Does a meetup at place v starting at `at` fit both trips?
create or replace function social.meetup_fits(a trip.sessions, b trip.sessions, v uuid, at timestamptz) returns boolean
language sql stable set search_path = '' as $$
  select coalesce((
    select ve.is_active and ve.is_public and ve.is_meetup_eligible
       and z.terminal_id = a.terminal_id and z.terminal_id = b.terminal_id
       and z.side = a.side and z.side = b.side and z.pax_area = a.pax_area and z.pax_area = b.pax_area
       and geo.zone_is_current(z)
       and ve.min_age <= (select min(extract(year from age(birth_date))) from core.accounts where id in (a.account_id, b.account_id))
       and at >= now() - interval '2 minutes' and at <= now() + interval '60 minutes'
       and at + interval '30 minutes' <= least(a.free_until, b.free_until) - interval '10 minutes'
       and geo.venue_open_at(v, at) and geo.venue_open_at(v, at + interval '29 minutes')
    from geo.venues ve join geo.zones z on z.id = ve.zone_id
    where ve.id = v and a.id is not null and b.id is not null), false);
$$;

-- ---------------------------------------------------------------- chat and safety plumbing (private)
-- Posts a message as `sender` (text and cards alike): next seq, read cursor, push, Realtime hints.
-- The hint carries the kind, so screens that only care about meetups can skip plain messages.
create or replace function social.post(p_match uuid, sender uuid, p_client_id uuid, p_kind text, p_body text, p_payload jsonb)
returns table (seq bigint, created_at timestamptz)
language plpgsql volatile set search_path = '' as $$
declare m social.matches; other uuid; s bigint;
begin
  select * into m from social.matches where id = p_match for update;
  other := social.other_member(m, sender);
  s := m.last_seq + 1;
  insert into social.messages (match_id, seq, sender_id, client_id, kind, body, payload)
  values (p_match, s, sender, p_client_id, p_kind, p_body, p_payload);
  update social.matches set last_seq = s, last_message_at = now() where id = p_match;
  update social.match_reads set last_read_seq = s where match_id = p_match and account_id = sender;
  insert into ops.outbox (topic, dedupe_key, payload)
  values ('push.message', 'msg:'||p_match||':'||s, jsonb_build_object('match_id', p_match, 'seq', s, 'to', other));
  perform social.nudge('match:' || p_match, 'msg', jsonb_build_object('seq', s, 'kind', p_kind));
  perform social.nudge('user:' || other, 'msg', jsonb_build_object('match_id', p_match, 'seq', s));
  return query select s, now();
end $$;

-- A meetup card in the chat. The body is a phrase without its subject ("suggested meeting at …");
-- the app puts "You" or the other person's name in front.
create or replace function social.post_card(mu social.meetups, sender uuid, event text, phrase text) returns void
language sql volatile set search_path = '' as $$
  select null from social.post(mu.match_id, sender, gen_random_uuid(), 'meetup_card', phrase,
                               jsonb_build_object('meetup_id', mu.id, 'version', mu.version, 'event', event));
$$;

-- Opens a safety case and its report (api.report and the meetup check-in). Priority 0 is answered
-- within an hour, 1 within four, 2 within a day.
create or replace function safety.open_case(reporter uuid, target uuid, p_match uuid, p_reason safety.report_reason,
                                            p_details text, p_evidence jsonb, p_priority smallint) returns uuid
language plpgsql volatile set search_path = '' as $$
declare cid uuid; rid uuid;
begin
  insert into safety.cases (subject_id, subject_ref, priority, sla_due_at)
  values (target, target, p_priority,
          now() + case p_priority when 0 then interval '1 hour' when 1 then interval '4 hours' else interval '24 hours' end)
  returning id into cid;
  insert into safety.reports (reporter_id, reported_id, subject_ref, match_id, reason, details, evidence, priority, case_id)
  values (reporter, target, target, p_match, p_reason, p_details, p_evidence, p_priority, cid)
  returning id into rid;
  insert into ops.outbox (topic, dedupe_key, payload)
  values ('report.created', 'report:'||rid, jsonb_build_object('case_id', cid, 'priority', p_priority));
  return rid;
end $$;

-- "images_of_me" hides the reported person's photos at once, before any human review.
create or replace function api.report(p_profile uuid, p_reason safety.report_reason, p_details text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); target uuid; mid uuid; rid uuid;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  select account_id into target from core.profiles where id = p_profile;
  if target is null or target = uid then raise exception 'bad_target'; end if;
  select id into mid from social.matches where account_lo = least(uid,target) and account_hi = greatest(uid,target) limit 1;
  rid := safety.open_case(uid, target, mid, p_reason, p_details,
           (select jsonb_build_object('profile', p.id, 'version', p.version) from core.profiles p where p.id = p_profile),
           (case when p_reason in ('under_18','images_of_me') then 0 when p_reason in ('unsafe','inappropriate_messages') then 1 else 2 end)::smallint);
  if p_reason = 'images_of_me' then
    update core.profile_media set state = 'pending_review'
     where state = 'approved' and profile_id in (select id from core.profiles where account_id = target);
  end if;
  return rid;
end $$;

-- ---------------------------------------------------------------- meetups (private)
-- A meetup the caller is one of the two people in. Membership only: after a block the safety
-- check-in still has to load. Changing a meetup also goes through social.my_match (not blocked).
create or replace function social.member_meetup(p_meetup uuid, uid uuid) returns social.meetups
language plpgsql stable set search_path = '' as $$
declare mu social.meetups;
begin
  select x.* into mu from social.meetups x join social.matches m on m.id = x.match_id
   where x.id = p_meetup and uid in (m.account_lo, m.account_hi);
  if mu.id is null then raise exception 'not_a_member'; end if;
  return mu;
end $$;

-- The match's one open meetup (suggested or confirmed), if any.
create or replace function social.open_meetup(p_match uuid) returns social.meetups
language sql stable set search_path = '' as $$
  select * from social.meetups where match_id = p_match and state in ('proposed', 'confirmed');
$$;

-- What a meetup looks like to one of its two people (null for no meetup).
create or replace function social.meetup_json(mu social.meetups, uid uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'meetup_id', mu.id, 'match_id', mu.match_id, 'state', mu.state, 'version', mu.version,
    'starts_at', mu.starts_at, 'ends_by', mu.ends_by, 'mine', mu.proposed_by = uid, 'intent', m.intent,
    'venue', jsonb_build_object('name', ve.name, 'category', ve.category, 'landmark', ve.landmark, 'zone_code', z.code),
    'walk_min', geo.walk_min((trip.current_session(uid)).zone_id, ve.id),     -- your own walk there
    'me', (select jsonb_build_object('photo', core.main_photo(p.id, m.airport_id))
             from core.profiles p where p.account_id = uid and p.intent = m.intent),
    'other', (select jsonb_build_object('first_name', p.first_name, 'photo', core.main_photo(p.id, m.airport_id))
                from core.profiles p where p.account_id = social.other_member(m, uid) and p.intent = m.intent))
  from social.matches m
  join geo.venues ve on ve.id = mu.venue_id
  join geo.zones z on z.id = ve.zone_id
  where m.id = mu.match_id;
$$;

-- A voucher is only good while its meetup is confirmed at that version. One trigger covers every way a
-- meetup leaves that state (change, cancel, block, a trip ending, completion).
create or replace function social.meetup_voids_vouchers() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.state = 'confirmed' and (new.state <> 'confirmed' or new.version <> old.version) then
    update partner.vouchers set state = 'voided' where meetup_id = new.id and state = 'issued';
  end if;
  return new;
end $$;
create trigger meetup_voids_vouchers after update of state, version on social.meetups
  for each row execute function social.meetup_voids_vouchers();

-- ---------------------------------------------------------------- options (HOP-081)
-- Places that fit for at least one start time (now, +15, +30), by walk time; an offer never moves a place up.
create or replace function api.meetup_options(p_match uuid)
returns table (venue_id uuid, name text, category geo.venue_category, landmark text, zone_code text, seating_note text,
               walk_min int, open_now boolean, slots int[])
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := core.require_active(); m social.matches; a trip.sessions; b trip.sessions;
begin
  m := social.my_match(p_match, uid);
  if not social.chat_open(m) then raise exception 'chat_closed'; end if;
  a := trip.current_session(m.account_lo);
  b := trip.current_session(m.account_hi);
  return query
  select ve.id, ve.name, ve.category, ve.landmark, z.code, ve.seating_note,
         greatest(geo.walk_min(a.zone_id, ve.id), geo.walk_min(b.zone_id, ve.id)),    -- the slower of the two walks
         geo.venue_open_at(ve.id, now()), sl.slots
  from geo.venues ve
  join geo.zones z on z.id = ve.zone_id
  cross join lateral (select array(select s from unnest(array[0, 15, 30]) s
                                   where social.meetup_fits(a, b, ve.id, now() + make_interval(mins => s))) slots) sl
  where z.terminal_id = a.terminal_id and cardinality(sl.slots) > 0
  order by 7, ve.name;
end $$;

-- ---------------------------------------------------------------- suggest, change, accept, cancel (HOP-080)
-- Suggests a place and time, or changes the open suggestion (new version; any acceptance is reset).
create or replace function api.propose_meetup(p_match uuid, p_venue uuid, p_starts_at timestamptz) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := core.require_active(); m social.matches; mu social.meetups; at timestamptz := greatest(p_starts_at, now());
begin
  m := social.my_match(p_match, uid);
  perform social.lock_pair(m.account_lo, m.account_hi);
  if not social.chat_open(m) then raise exception 'chat_closed'; end if;
  if not social.meetup_fits(trip.current_session(m.account_lo), trip.current_session(m.account_hi), p_venue, at) then
    raise exception 'meetup_does_not_fit'; end if;
  mu := social.open_meetup(p_match);
  if mu.id is not null then
    update social.meetups set venue_id = p_venue, starts_at = at, ends_by = at + interval '30 minutes', version = version + 1,
           proposed_by = uid, accepted_by = null, state = 'proposed', share_token = null, updated_at = now()
     where id = mu.id returning * into mu;
    perform social.post_card(mu, uid, 'changed', 'changed the meetup to ' || (select name from geo.venues where id = p_venue));
  else
    insert into social.meetups (match_id, venue_id, starts_at, ends_by, proposed_by)
    values (p_match, p_venue, at, at + interval '30 minutes', uid) returning * into mu;
    perform social.post_card(mu, uid, 'proposed', 'suggested meeting at ' || (select name from geo.venues where id = p_venue));
  end if;
  return social.meetup_json(mu, uid);
end $$;

create or replace function api.accept_meetup(p_meetup uuid, p_version int) returns uuid  -- returns voucher id or null
language plpgsql security definer set search_path = '' as $$
declare uid uuid := core.require_active(); mu social.meetups; m social.matches; o partner.offers; vid uuid;
begin
  mu := social.member_meetup(p_meetup, uid);
  m := social.my_match(mu.match_id, uid);
  perform social.lock_pair(m.account_lo, m.account_hi);
  select * into mu from social.meetups where id = p_meetup for update;
  if uid = mu.proposed_by then raise exception 'not_allowed'; end if;
  if mu.state <> 'proposed' or mu.version <> p_version then raise exception 'stale_proposal'; end if;
  if not social.chat_open(m) then raise exception 'chat_closed'; end if;
  -- the start may have passed while it waited; then it counts from now
  if not social.meetup_fits(trip.current_session(m.account_lo), trip.current_session(m.account_hi), mu.venue_id,
                            greatest(mu.starts_at, now())) then raise exception 'meetup_does_not_fit'; end if;
  update social.meetups set state = 'confirmed', accepted_by = uid, updated_at = now(),
         starts_at = greatest(starts_at, now()), ends_by = greatest(starts_at, now()) + interval '30 minutes',
         share_token = encode(extensions.gen_random_bytes(18), 'base64') where id = p_meetup
  returning * into mu;

  -- vouchers (FR-12): as in migration 0002; nothing issues until partner offers exist
  select o2.* into o from partner.offers o2 join partner.offer_venues ov on ov.offer_id = o2.id
   where ov.venue_id = mu.venue_id and o2.state = 'live' and o2.scope = 'meetup_pair'
     and m.intent = any(o2.intents) and o2.valid @> now()
     and (o2.total_cap is null or (select count(*) from partner.vouchers v where v.offer_id = o2.id) < o2.total_cap)
   order by o2.funded_by = 'partner' desc limit 1;
  if o.id is not null then
    insert into partner.vouchers (offer_id, offer_version, venue_id, meetup_id, holder_ids, code, secret, redeemable)
    values (o.id, o.version, mu.venue_id, mu.id, array[m.account_lo, m.account_hi],
            upper(substr(translate(encode(extensions.gen_random_bytes(8),'base64'),'+/=0O1IL',''),1,6)),
            extensions.gen_random_bytes(32),
            tstzrange(mu.starts_at - interval '15 minutes', mu.starts_at + interval '60 minutes'))
    returning id into vid;
  end if;
  insert into ops.outbox (topic, dedupe_key, payload)
  values ('push.meetup_confirmed', 'meetup:'||p_meetup||':'||mu.version, jsonb_build_object('meetup_id', p_meetup)),
         ('safety.checkin', 'checkin:'||p_meetup||':'||mu.version, jsonb_build_object('meetup_id', p_meetup, 'at', mu.starts_at + interval '30 minutes'))
  on conflict (dedupe_key) do nothing;
  perform social.post_card(mu, uid, 'confirmed', 'confirmed the meetup at ' || (select name from geo.venues where id = mu.venue_id));
  return vid;
end $$;

create or replace function api.cancel_meetup(p_meetup uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := core.require_active(); mu social.meetups; m social.matches;
begin
  mu := social.member_meetup(p_meetup, uid);
  m := social.my_match(mu.match_id, uid);
  perform social.lock_pair(m.account_lo, m.account_hi);
  update social.meetups set state = 'cancelled', updated_at = now()
   where id = p_meetup and state in ('proposed', 'confirmed') returning * into mu;
  if mu.id is not null and social.chat_open(m) then perform social.post_card(mu, uid, 'cancelled', 'cancelled the meetup'); end if;
end $$;

-- ---------------------------------------------------------------- reading meetups
create or replace function api.meetup(p_meetup uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select social.meetup_json(social.member_meetup(p_meetup, core.require_active()), core.require_active());
$$;

-- The chat's open meetup, for its cards and header (null when there is none).
create or replace function api.current_meetup(p_match uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := core.require_active();
begin
  perform social.my_match(p_match, uid);
  return social.meetup_json(social.open_meetup(p_match), uid);
end $$;

-- Your next confirmed meetup, for the trip pass.
create or replace function api.next_meetup() returns jsonb
language sql stable security definer set search_path = '' as $$
  select social.meetup_json(x, m0.uid)
  from (select core.require_active() uid) m0
  join social.matches m on m0.uid in (m.account_lo, m.account_hi) and not social.is_blocked(m.account_lo, m.account_hi)
  join social.meetups x on x.match_id = m.id and x.state = 'confirmed' and x.ends_by > now()
  order by x.starts_at limit 1;
$$;

-- ---------------------------------------------------------------- safety check-in (HOP-083)
-- The meetup to ask about: confirmed, started 30+ minutes ago (within a day), not answered by you yet.
-- A block doesn't hide it: that is when the check-in matters most.
create or replace function api.pending_checkin() returns jsonb
language sql stable security definer set search_path = '' as $$
  select social.meetup_json(x, m0.uid)
  from (select core.require_active() uid) m0
  join social.matches m on m0.uid in (m.account_lo, m.account_hi)
  join social.meetups x on x.match_id = m.id and x.state in ('confirmed', 'completed')
   and x.starts_at <= now() - interval '30 minutes' and x.starts_at > now() - interval '1 day'
  where not exists (select 1 from social.meetup_checkins c where c.meetup_id = x.id and c.account_id = m0.uid)
  order by x.starts_at desc limit 1;
$$;

-- "I felt unsafe" opens a top-priority safety case about the other person, with the meetup as evidence.
create or replace function api.meetup_checkin(p_meetup uuid, p_outcome text, p_rating int default null, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := core.require_active(); mu social.meetups; m social.matches;
begin
  mu := social.member_meetup(p_meetup, uid);
  if mu.state not in ('confirmed', 'completed') then raise exception 'not_a_meetup'; end if;
  if mu.starts_at > now() then raise exception 'too_early'; end if;     -- else an early answer would skip the real check-in
  if p_outcome not in ('great', 'fine', 'unsafe') then raise exception 'bad_outcome'; end if;
  if p_rating is not null and p_rating not between 1 and 5 then raise exception 'bad_rating'; end if;
  if char_length(p_note) > 1000 then raise exception 'note_too_long'; end if;
  insert into social.meetup_checkins (meetup_id, account_id, outcome, rating, note)
  values (p_meetup, uid, p_outcome, p_rating, nullif(btrim(p_note), ''))
  on conflict (meetup_id, account_id) do nothing;
  if not found then return; end if;          -- answered already
  if p_outcome = 'unsafe' then
    select * into m from social.matches where id = mu.match_id;
    perform safety.open_case(uid, social.other_member(m, uid), m.id, 'unsafe', nullif(btrim(p_note), ''),
      jsonb_build_object('meetup_id', mu.id, 'venue_id', mu.venue_id, 'starts_at', mu.starts_at, 'rating', p_rating), 0::smallint);
  end if;
end $$;

-- ---------------------------------------------------------------- expiry (adds meetups to the every-minute job)
create or replace function trip.expire_sessions() returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  update trip.sessions set state = 'expired', ended_at = now()
   where state in ('active', 'hidden') and (free_until <= now() or hard_expires_at <= now());
  get diagnostics n = row_count;
  -- Likes go with the trip they were sent from, whether it ran out or was ended early.
  update social.likes l set state = 'expired'
    from trip.sessions s where l.from_session = s.id and l.state = 'pending' and s.state in ('expired', 'ended') and s.ended_at > now() - interval '1 day';
  -- Meetups: a suggestion nobody accepted lapses at its start; a confirmed one is done at its end;
  -- either is cancelled once one of the two has no trip left. (Vouchers follow by trigger.)
  update social.meetups set state = 'expired', updated_at = now() where state = 'proposed' and starts_at < now() - interval '5 minutes';
  update social.meetups set state = 'completed', updated_at = now() where state = 'confirmed' and ends_by <= now();
  update social.meetups x set state = 'cancelled', updated_at = now()
    from social.matches m
   where m.id = x.match_id and x.state in ('proposed', 'confirmed')
     and exists (select 1 from unnest(array[m.account_lo, m.account_hi]) who
                 where not exists (select 1 from trip.sessions s where s.account_id = who and s.state in ('active', 'hidden')
                                     and s.free_until > now() and s.hard_expires_at > now()));
  delete from trip.travel_private where purge_after <= now();
  return n;
end $$;

-- ---------------------------------------------------------------- send_message on the shared post helper
-- p_kind stays in the signature for the app build in use; only 'text' is accepted (cards come from the meetup functions).
create or replace function api.send_message(p_match uuid, p_client_id uuid, p_kind text, p_body text, p_payload jsonb default null)
returns table (seq bigint, created_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare uid uuid := core.require_active(); m social.matches; existing social.messages;
begin
  m := social.my_match(p_match, uid);
  perform social.lock_pair(uid, social.other_member(m, uid));
  -- a replay of a message that already went through answers the same, even if the chat closed since
  select * into existing from social.messages x where x.match_id = p_match and x.sender_id = uid and x.client_id = p_client_id;
  if existing.seq is not null then return query select existing.seq, existing.created_at; return; end if;
  select * into m from social.matches where id = p_match;
  if not social.chat_open(m) then raise exception 'chat_closed'; end if;
  if p_kind <> 'text' then raise exception 'bad_kind'; end if;
  if coalesce(btrim(p_body), '') = '' then raise exception 'empty_message'; end if;
  if char_length(p_body) > 2000 then raise exception 'message_too_long'; end if;
  return query select * from social.post(p_match, uid, p_client_id, 'text', btrim(p_body), null);
end $$;

-- ---------------------------------------------------------------- grants
revoke all on function geo.venue_open_at(uuid, timestamptz), geo.walk_min(uuid, uuid),
  social.meetup_fits(trip.sessions, trip.sessions, uuid, timestamptz), social.post(uuid, uuid, uuid, text, text, jsonb),
  social.post_card(social.meetups, uuid, text, text), safety.open_case(uuid, uuid, uuid, safety.report_reason, text, jsonb, smallint),
  social.member_meetup(uuid, uuid), social.open_meetup(uuid), social.meetup_json(social.meetups, uuid)
  from public, anon, authenticated;
revoke all on function api.meetup_options(uuid), api.propose_meetup(uuid, uuid, timestamptz), api.accept_meetup(uuid, int),
  api.cancel_meetup(uuid), api.meetup(uuid), api.current_meetup(uuid), api.next_meetup(), api.pending_checkin(),
  api.meetup_checkin(uuid, text, int, text), api.report(uuid, safety.report_reason, text) from public, anon;
grant execute on function api.meetup_options(uuid), api.propose_meetup(uuid, uuid, timestamptz), api.accept_meetup(uuid, int),
  api.cancel_meetup(uuid), api.meetup(uuid), api.current_meetup(uuid), api.next_meetup(), api.pending_checkin(),
  api.meetup_checkin(uuid, text, int, text), api.report(uuid, safety.report_reason, text) to authenticated;
