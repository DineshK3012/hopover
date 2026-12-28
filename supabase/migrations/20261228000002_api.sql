-- Hopover · core API functions (exposed schema `api`)
-- Each function: security definer, fixed search_path, derives the caller from auth.uid(),
-- re-checks eligibility inside the transaction, never trusts client ids/flags/times.

-- ---------------------------------------------------------------- helpers (private)
create or replace function social.is_blocked(a uuid, b uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from social.blocks
                 where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a));
$$;

-- canonical pair lock: serialises block / like-accept / message for one pair
create or replace function social.lock_pair(a uuid, b uuid) returns void
language sql volatile set search_path = '' as $$
  select pg_advisory_xact_lock(hashtextextended(least(a,b)::text || greatest(a,b)::text, 0));
$$;

create or replace function core.require_active() returns uuid
language plpgsql stable set search_path = '' as $$
declare uid uuid := auth.uid(); st core.account_state;
begin
  if uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  select state into st from core.accounts where id = uid;
  if st is distinct from 'active' then raise exception 'account_not_active' using errcode = '42501'; end if;
  return uid;
end $$;

create or replace function trip.live_session(uid uuid) returns trip.sessions
language sql stable set search_path = '' as $$
  select s.* from trip.sessions s
  where s.account_id = uid and s.state = 'active'
    and s.free_until > now() and s.hard_expires_at > now()
    and s.verified_at > now() - interval '20 minutes';   -- freshness, tune in field tests
$$;

-- ---------------------------------------------------------------- check-in (FR-02)
-- Called by the check-in Edge Function after it validates the fix. Coordinates are
-- used for the containment test only and are not stored anywhere.
create or replace function api.check_in(
  p_lat double precision, p_lng double precision, p_accuracy_m real,
  p_zone_id uuid, p_free_until timestamptz, p_intents core.intent[])
returns uuid language plpgsql security definer set search_path = '' as $$
declare uid uuid := core.require_active(); pt extensions.geography; t geo.terminals; z geo.zones; sid uuid;
begin
  if p_accuracy_m > 150 then raise exception 'location_inaccurate'; end if;
  pt := extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography;
  select * into t from geo.terminals
   where extensions.st_dwithin(geofence, pt, greatest(p_accuracy_m, 50)) limit 1;
  if t.id is null then raise exception 'outside_airport'; end if;
  select * into z from geo.zones where id = p_zone_id and terminal_id = t.id;
  if z.id is null then raise exception 'zone_not_in_terminal'; end if;
  if p_free_until <= now() + interval '10 minutes' or p_free_until > now() + interval '6 hours' then
    raise exception 'bad_free_window'; end if;

  update trip.sessions set state = 'ended', ended_at = now()
   where account_id = uid and state in ('active','hidden');
  insert into trip.sessions (account_id, airport_id, terminal_id, zone_id, side, pax_area, live_intents,
                             verified_at, verify_accuracy_m, free_until, hard_expires_at)
  values (uid, t.airport_id, t.id, z.id, z.side, z.pax_area, p_intents, now(), p_accuracy_m,
          p_free_until, now() + interval '6 hours')
  returning id into sid;
  insert into ops.audit_events(actor, action, target) values ('user:'||uid, 'check_in', 'session:'||sid);
  return sid;
end $$;

-- ---------------------------------------------------------------- discovery (FR-04)
-- Returns a safe projection only: no account ids, no flight, no exact times.
create or replace function api.discover(p_intent core.intent, p_limit int default 20)
returns table (profile_id uuid, first_name text, age int, headline text, verified boolean,
               zone_code text, overlap_min int, free_label text, score real)
language plpgsql security definer set search_path = '' as $$
declare uid uuid := core.require_active(); me trip.sessions; mp core.profiles; myage int;
begin
  me := trip.live_session(uid);
  if me.id is null then raise exception 'no_live_session'; end if;
  if not (p_intent = any(me.live_intents)) then raise exception 'intent_not_live'; end if;
  select * into mp from core.profiles where account_id = uid and intent = p_intent;
  select extract(year from age(birth_date))::int into myage from core.accounts where id = uid;

  return query
  with cand as (
    select p.id pid, p.first_name, p.headline, a.is_selfie_verified ver, s.zone_id, s.free_until, p.account_id,
           extract(year from age(a.birth_date))::int cage, p.gender, p.show_me, p.age_min, p.age_max,
           p.verified_only_visibility, p.completeness, s.verified_at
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
         case when c.free_until - now() < interval '20 minutes' then 'leaving soon'
              when c.free_until - now() < interval '50 minutes' then '~' || (round(extract(epoch from c.free_until - now())/900)*15)::int || ' min'
              else '~' || trim_scale(round((extract(epoch from c.free_until - now())/3600)::numeric * 2) / 2) || ' h' end,
         ( 1.0
           + case when c.zone_id = me.zone_id then 0.6 else 0 end
           + least(extract(epoch from (least(c.free_until, me.free_until) - now())) / 3600, 2) * 0.5
           + case when c.ver then 0.3 else 0 end
           + c.completeness / 200.0
           + case when exists (select 1 from social.likes l where l.from_profile = c.pid and l.to_profile = mp.id and l.state = 'pending') then 0.8 else 0 end
         )::real
  from cand c join geo.zones z on z.id = c.zone_id
  where (p_intent = 'networking' or (
           (mp.show_me is null or c.gender = any(mp.show_me)) and (c.show_me is null or mp.gender = any(c.show_me))
           and c.cage between coalesce(mp.age_min,18) and coalesce(mp.age_max,99)
           and myage between coalesce(c.age_min,18) and coalesce(c.age_max,99)))
    and (not c.verified_only_visibility or (select is_selfie_verified from core.accounts where id = uid))
  order by 9 desc, c.verified_at desc        -- never ordered by distance
  limit least(p_limit, 30);
end $$;

-- ---------------------------------------------------------------- like / accept (FR-05)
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
          expires_at = excluded.expires_at, idempotency_key = excluded.idempotency_key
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
    values ('push.like', 'like:'||lid, jsonb_build_object('to', tp.account_id, 'intent', tp.intent));
  end if;
  return query select lid, mid;
end $$;

create or replace function api.pass(p_profile uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := core.require_active(); me trip.sessions;
begin
  me := trip.live_session(uid);
  if me.id is null then raise exception 'no_live_session'; end if;
  insert into social.swipes (session_id, target_profile_id, action) values (me.id, p_profile, 'pass') on conflict do nothing;
end $$;

-- ---------------------------------------------------------------- messages (FR-06)
create or replace function api.send_message(p_match uuid, p_client_id uuid, p_kind text, p_body text, p_payload jsonb default null)
returns table (seq bigint, created_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare uid uuid := core.require_active(); m social.matches; other uuid; s bigint; existing social.messages;
begin
  select * into m from social.matches where id = p_match;
  if m.id is null or uid not in (m.account_lo, m.account_hi) then raise exception 'not_a_member'; end if;
  other := case when uid = m.account_lo then m.account_hi else m.account_lo end;
  perform social.lock_pair(uid, other);
  select * into m from social.matches where id = p_match for update;    -- re-read under lock
  if m.state <> 'active' or social.is_blocked(uid, other) then raise exception 'chat_closed'; end if;
  if p_kind not in ('text','zone_card','meetup_card','contact_card') then raise exception 'bad_kind'; end if;

  select * into existing from social.messages x where x.match_id = p_match and x.sender_id = uid and x.client_id = p_client_id;
  if existing.seq is not null then return query select existing.seq, existing.created_at; return; end if;

  s := m.last_seq + 1;
  insert into social.messages (match_id, seq, sender_id, client_id, kind, body, payload)
  values (p_match, s, uid, p_client_id, p_kind, p_body, p_payload);
  update social.matches set last_seq = s, last_message_at = now() where id = p_match;
  update social.match_reads set last_read_seq = s where match_id = p_match and account_id = uid;
  insert into ops.outbox (topic, dedupe_key, payload)
  values ('push.message', 'msg:'||p_match||':'||s, jsonb_build_object('match_id', p_match, 'seq', s, 'to', other));
  -- Realtime: the API layer broadcasts {match_id, seq} on private channel "match:<id>" after commit.
  return query select s, now();
end $$;

create or replace function api.messages_since(p_match uuid, p_after bigint, p_limit int default 100)
returns setof social.messages language plpgsql security definer set search_path = '' as $$
declare uid uuid := core.require_active(); m social.matches;
begin
  select * into m from social.matches where id = p_match;
  if m.id is null or uid not in (m.account_lo, m.account_hi) then raise exception 'not_a_member'; end if;
  if social.is_blocked(m.account_lo, m.account_hi) then raise exception 'chat_closed'; end if;
  return query select * from social.messages x where x.match_id = p_match and x.seq > p_after and x.deleted_at is null
               order by x.seq limit least(p_limit, 200);
end $$;

-- ---------------------------------------------------------------- block (FR-08)
create or replace function api.block(p_profile uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); target uuid;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  select account_id into target from core.profiles where id = p_profile;
  if target is null or target = uid then raise exception 'bad_target'; end if;
  perform social.lock_pair(uid, target);
  insert into social.blocks (blocker_id, blocked_id) values (uid, target) on conflict do nothing;
  update social.matches set state = 'blocked', ended_at = now()
   where account_lo = least(uid,target) and account_hi = greatest(uid,target) and state = 'active';
  update social.meetups set state = 'cancelled', updated_at = now()
   where state in ('proposed','confirmed') and match_id in
     (select id from social.matches where account_lo = least(uid,target) and account_hi = greatest(uid,target));
  update social.likes set state = 'withdrawn'
   where state = 'pending' and (from_profile, to_profile) in
     (select a.id, b.id from core.profiles a, core.profiles b
       where (a.account_id = uid and b.account_id = target) or (a.account_id = target and b.account_id = uid));
  update partner.vouchers set state = 'voided'
   where state = 'issued' and meetup_id in (select mu.id from social.meetups mu join social.matches m on m.id = mu.match_id
     where m.account_lo = least(uid,target) and m.account_hi = greatest(uid,target));
  insert into ops.audit_events(actor, action, target) values ('user:'||uid, 'block', 'account:'||target);
end $$;

-- ---------------------------------------------------------------- report (FR-08.2, 08.7)
-- "images_of_me" hides the reported person's photos at once, before any human review.
create or replace function api.report(p_profile uuid, p_reason safety.report_reason, p_details text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); target uuid; mid uuid; pr smallint; cid uuid; rid uuid;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  select account_id into target from core.profiles where id = p_profile;
  if target is null or target = uid then raise exception 'bad_target'; end if;
  select id into mid from social.matches where account_lo = least(uid,target) and account_hi = greatest(uid,target) limit 1;
  pr := case when p_reason in ('under_18','images_of_me') then 0 when p_reason in ('unsafe','inappropriate_messages') then 1 else 2 end;
  insert into safety.cases (subject_id, subject_ref, priority, sla_due_at)
  values (target, target, pr, now() + case pr when 0 then interval '1 hour' when 1 then interval '4 hours' else interval '24 hours' end)
  returning id into cid;
  insert into safety.reports (reporter_id, reported_id, subject_ref, match_id, reason, details, evidence, priority, case_id)
  values (uid, target, target, mid, p_reason, p_details,
          (select jsonb_build_object('profile', p.id, 'version', p.version) from core.profiles p where p.id = p_profile), pr, cid)
  returning id into rid;
  if p_reason = 'images_of_me' then
    update core.profile_media set state = 'pending_review'
     where state = 'approved' and profile_id in (select id from core.profiles where account_id = target);
  end if;
  insert into ops.outbox (topic, dedupe_key, payload)
  values ('report.created', 'report:'||rid, jsonb_build_object('case_id', cid, 'priority', pr));
  return rid;
end $$;

-- ---------------------------------------------------------------- meetups + vouchers (FR-07, FR-12)
create or replace function api.accept_meetup(p_meetup uuid, p_version int) returns uuid  -- returns voucher id or null
language plpgsql security definer set search_path = '' as $$
declare uid uuid := core.require_active(); mu social.meetups; m social.matches; o partner.offers; vid uuid;
begin
  select * into mu from social.meetups where id = p_meetup for update;
  select * into m from social.matches where id = mu.match_id;
  if uid not in (m.account_lo, m.account_hi) or uid = mu.proposed_by then raise exception 'not_allowed'; end if;
  if mu.state <> 'proposed' or mu.version <> p_version then raise exception 'stale_proposal'; end if;
  if m.state <> 'active' or social.is_blocked(m.account_lo, m.account_hi) then raise exception 'chat_closed'; end if;
  if mu.ends_by > least((trip.live_session(m.account_lo)).free_until, (trip.live_session(m.account_hi)).free_until)
     then raise exception 'not_enough_time'; end if;
  update social.meetups set state = 'confirmed', accepted_by = uid, updated_at = now(),
         share_token = encode(extensions.gen_random_bytes(18), 'base64') where id = p_meetup;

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
         ('safety.checkin', 'checkin:'||p_meetup, jsonb_build_object('meetup_id', p_meetup, 'at', mu.starts_at + interval '30 minutes'));
  return vid;
end $$;

-- Partner staff redemption. Called by the partner-portal server route after it verified
-- the rotating QR signature (HMAC over voucher secret + 30 s time step) or the code.
create or replace function api.redeem_voucher(p_code text, p_venue uuid, p_bill numeric, p_method text)
returns table (redemption_id uuid, offer_title text, discount numeric)
language plpgsql security definer set search_path = '' as $$
declare staff uuid := auth.uid(); v partner.vouchers; o partner.offers; d numeric; fee numeric; rid uuid;
begin
  select * into v from partner.vouchers where code = upper(p_code) for update;
  if v.id is null then raise exception 'voucher_not_found'; end if;
  select * into o from partner.offers where id = v.offer_id;
  if not exists (select 1 from partner.partner_users pu where pu.user_id = staff and pu.partner_id = o.partner_id
                  and (pu.venue_ids is null or p_venue = any(pu.venue_ids))) then raise exception 'not_partner_staff'; end if;
  if v.venue_id is not null and v.venue_id <> p_venue then raise exception 'wrong_venue'; end if;
  if v.state <> 'issued' then raise exception 'voucher_%', v.state; end if;
  if not v.redeemable @> now() then raise exception 'voucher_outside_window'; end if;
  if o.min_spend is not null and coalesce(p_bill,0) < o.min_spend then raise exception 'below_min_spend'; end if;

  d := case o.value_type when 'percent' then round(coalesce(p_bill,0) * o.value / 100, 2)
                         when 'flat' then o.value else null end;
  if o.max_discount is not null and d is not null then d := least(d, o.max_discount); end if;
  fee := case o.fee->>'type' when 'flat' then (o.fee->>'inr')::numeric
                             when 'percent' then round(coalesce(p_bill,0) * (o.fee->>'pct')::numeric / 100, 2) else 0 end;

  insert into partner.redemptions (voucher_id, venue_id, staff_user_id, method, bill_amount, discount_amount, fee_amount)
  values (v.id, p_venue, staff, p_method, p_bill, d, fee) returning id into rid;
  update partner.vouchers set state = 'redeemed' where id = v.id;
  insert into finance.ledger (partner_id, source, source_id, amount, currency) values (o.partner_id, 'redemption', rid, fee, o.currency);
  insert into ops.outbox (topic, dedupe_key, payload)
  values ('push.voucher_redeemed', 'red:'||rid, jsonb_build_object('to', v.holder_ids, 'voucher', v.id));
  return query select rid, o.title, d;
end $$;

-- ---------------------------------------------------------------- close an account (FR-10.4)
-- Called by the deletion job with the registration details already encrypted by the server.
create or replace function safety.close_account(p_account uuid, p_details_enc bytea) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from core.accounts where id = p_account) then raise exception 'no_account'; end if;
  insert into safety.registration_archive (account_ref, details_enc) values (p_account, p_details_enc)
  on conflict (account_ref) do nothing;
  delete from core.accounts where id = p_account;   -- cascades to profiles, photos, chats, trips
  delete from auth.users where id = p_account;
end $$;

-- Daily job: erase what has passed its legal retention period.
create or replace function safety.purge_expired() returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from safety.registration_archive where retain_until < now() and not legal_hold;
  delete from safety.removed_content where retain_until < now() and not legal_hold;
  delete from safety.reports r where r.retain_until < now()          -- never while its case is still open
     and not exists (select 1 from safety.cases c where c.id = r.case_id and c.closed_at is null);
  delete from safety.actions a using safety.cases c where a.case_id = c.id and c.closed_at < now() - interval '180 days'
     and not exists (select 1 from safety.reports r where r.case_id = c.id);
  delete from safety.cases c where c.closed_at < now() - interval '180 days'
     and not exists (select 1 from safety.reports r where r.case_id = c.id);
end $$;
revoke all on function safety.close_account(uuid, bytea), safety.purge_expired() from public, anon, authenticated;

-- ---------------------------------------------------------------- grants
revoke all on all functions in schema api from public, anon;
grant execute on all functions in schema api to authenticated;
