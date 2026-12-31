-- Hopover · perks and vouchers (HOP-120…123; the server side of HOP-133/134). Plan: docs/plans/14-perks-and-vouchers.md
--
-- Offers live on places. A meetup offer issues one shared voucher when a meetup there is confirmed;
-- a traveller offer issues a personal one when you tap "Get offer". A voucher shows no name, intent
-- or photo. Its code changes every 30 s: the app gets a display key made from the voucher's secret
-- (the secret never leaves the server) and works out the code for each 30-second step; the counter
-- checks it here, allowing the step before and after. Staff check a code first, then confirm with the
-- bill. A redemption can be voided for 10 minutes, which reverses its ledger row.

-- ---------------------------------------------------------------- schema
alter table partner.vouchers
  add column checked_by uuid references auth.users(id),
  add column checked_at timestamptz,
  add column checked_method text check (checked_method in ('qr', 'code'));
-- One live redemption per voucher; a voided one can be followed by another.
alter table partner.redemptions drop constraint redemptions_voucher_id_key;
create unique index redemptions_live on partner.redemptions (voucher_id) where voided_at is null;
create index on partner.vouchers (offer_id, state);
-- Replaced below: the counter now checks a rotating code first, then confirms with the bill.
drop function api.redeem_voucher(text, uuid, numeric, text);
create index on partner.vouchers using gin (holder_ids);
create index vouchers_open_at_venue on partner.vouchers (venue_id) where state = 'issued';

-- ---------------------------------------------------------------- the rotating code (private)
-- 6 characters from an alphabet without 0, O, 1, I or L. The app does the same sum (lib/perks.ts).
create or replace function partner.code_at(k bytea, step bigint) returns text
language sql immutable set search_path = '' as $$
  select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', get_byte(x.d, i) % 31 + 1, 1), '' order by i)
  from (select extensions.digest(encode(k, 'hex') || ':' || step, 'sha256') d) x, generate_series(0, 5) i;
$$;
create or replace function partner.display_key(v partner.vouchers) returns bytea
language sql immutable set search_path = '' as $$ select extensions.hmac(v.secret, convert_to('display', 'UTF8'), 'sha256') $$;
create or replace function partner.step_now() returns bigint
language sql stable set search_path = '' as $$ select floor(extract(epoch from now()) / 30)::bigint $$;
-- Does this value (the 6 characters) match the voucher's code now, or one step either side?
create or replace function partner.code_ok(v partner.vouchers, code text) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from generate_series(-1, 1) d where partner.code_at(partner.display_key(v), partner.step_now() + d) = code);
$$;

-- The short reference both the receipt and the counter show ("HV-7Q2K").
create or replace function partner.voucher_ref(v partner.vouchers) returns text
language sql immutable set search_path = '' as $$ select 'HV-' || right(v.code, 4) $$;
create or replace function partner.offer_kind(o partner.offers) returns text
language sql immutable set search_path = '' as $$ select case when o.scope = 'traveller' then 'traveller' else 'meetup' end $$;
-- Out and still usable, or used: what counts toward caps and limits. A lapsed voucher frees its place
-- at once, whether or not the expiry job has run yet.
create or replace function partner.counts(x partner.vouchers) returns boolean
language sql stable set search_path = '' as $$
  select x.state = 'redeemed' or (x.state = 'issued' and upper(x.redeemable) > now());
$$;
-- Raises unless the voucher can be shown or redeemed right now.
create or replace function partner.assert_usable(v partner.vouchers) returns void
language plpgsql stable set search_path = '' as $$
begin
  if v.state <> 'issued' then raise exception 'voucher_%', v.state; end if;
  if upper(v.redeemable) < now() then raise exception 'voucher_expired'; end if;
  if lower(v.redeemable) > now() then raise exception 'voucher_not_yet'; end if;
end $$;

-- ---------------------------------------------------------------- offers (private)
create or replace function partner.venue_tz(v uuid) returns text
language sql stable set search_path = '' as $$
  select a.tz from geo.venues ve join geo.zones z on z.id = ve.zone_id join geo.terminals t on t.id = z.terminal_id
  join geo.airports a on a.id = t.airport_id where ve.id = v;
$$;

-- Is the offer running at place v at time `at`: live, in its dates and hours, and under its caps?
-- hours: null (whenever the place is open) or [{"dow":[1,2,3,4,5],"from":"17:00","to":"21:00"}] in airport time.
-- Caps count vouchers that are out or used (partner.counts); voided and lapsed ones free their place.
create or replace function partner.offer_open(o partner.offers, v uuid, at timestamptz) returns boolean
language sql stable set search_path = '' as $$
  with t as (select partner.venue_tz(v) tz),
       l as (select at at time zone t.tz lt, ((at at time zone t.tz)::date)::timestamp at time zone t.tz day_start from t)
  select o.state = 'live' and o.valid @> at
     and exists (select 1 from partner.offer_venues ov where ov.offer_id = o.id and ov.venue_id = v)
     and (o.hours is null or exists (
           select 1 from jsonb_array_elements(o.hours) h
           where extract(dow from l.lt)::int in (select jsonb_array_elements_text(h->'dow')::int)
             and l.lt::time >= (h->>'from')::time and l.lt::time < (h->>'to')::time))
     and (o.total_cap is null or (select count(*) from partner.vouchers x where x.offer_id = o.id and partner.counts(x)) < o.total_cap)
     and (o.daily_cap is null or (select count(*) from partner.vouchers x where x.offer_id = o.id and partner.counts(x)
                                   and x.created_at >= l.day_start and x.created_at < l.day_start + interval '1 day') < o.daily_cap)
  from l;
$$;

-- How many more vouchers this person can have from the offer.
create or replace function partner.left_for(o partner.offers, uid uuid) returns int
language sql stable set search_path = '' as $$
  select greatest(o.per_user_limit - (select count(*) from partner.vouchers x
           where x.offer_id = o.id and x.holder_ids @> array[uid] and partner.counts(x))::int, 0);
$$;

create or replace function partner.issue(o partner.offers, v uuid, p_meetup uuid, holders uuid[], win tstzrange) returns uuid
language sql volatile set search_path = '' as $$
  insert into partner.vouchers (offer_id, offer_version, venue_id, meetup_id, holder_ids, code, secret, redeemable)
  values (o.id, o.version, v, p_meetup, holders,
          upper(substr(translate(encode(extensions.gen_random_bytes(9), 'base64'), '+/=0O1IL', ''), 1, 8)),
          extensions.gen_random_bytes(32), win)
  returning id;
$$;

create or replace function partner.expire_vouchers() returns void
language sql volatile set search_path = '' as $$
  update partner.vouchers set state = 'expired' where state = 'issued' and upper(redeemable) < now();
$$;
do $$ begin
  begin
    create extension if not exists pg_cron with schema pg_catalog;
  exception when others then raise notice 'pg_cron not available (%), voucher expiry not scheduled', sqlerrm; return;
  end;
  perform cron.schedule('hopover-voucher-expiry', '*/5 * * * *', 'select partner.expire_vouchers()');
end $$;

-- ---------------------------------------------------------------- what travellers read
-- Offers at open places on your side of security in your terminal, meetup offers first, then nearest.
-- At most one offer is "Featured" per zone. An offer you hold a voucher for stays, even once its cap is reached.
create or replace function api.perks()
returns table (offer_id uuid, venue_id uuid, kind text, title text, terms text, value_type partner.value_type, value numeric,
               min_spend numeric, max_discount numeric, featured boolean, funded_by text, venue_name text,
               category geo.venue_category, zone_code text, landmark text, walk_min int, valid_until timestamptz,
               left_for_you int, voucher_id uuid)
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := core.require_active(); s trip.sessions := trip.current_session(uid);
        my_age int := (select extract(year from age(birth_date))::int from core.accounts where id = uid);
begin
  if s.id is null then return; end if;
  return query
  select o.id, ve.id, partner.offer_kind(o), o.title, o.terms, o.value_type, o.value,
         o.min_spend, o.max_discount,
         o.is_featured and row_number() over (partition by z.id order by o.is_featured desc, o.created_at) = 1,
         o.funded_by, ve.name, ve.category, z.code, ve.landmark, geo.walk_min(s.zone_id, ve.id), upper(o.valid),
         partner.left_for(o, uid), mine.id
  from partner.offers o
  join partner.offer_venues ov on ov.offer_id = o.id
  join geo.venues ve on ve.id = ov.venue_id
  join geo.zones z on z.id = ve.zone_id
  left join lateral (select x.id from partner.vouchers x where x.offer_id = o.id and x.venue_id = ve.id and x.holder_ids @> array[uid]
                        and x.state = 'issued' and upper(x.redeemable) > now() order by x.created_at desc limit 1) mine on true
  where o.scope in ('meetup_pair', 'traveller', 'hopover_perk') and o.intents && s.live_intents
    and z.terminal_id = s.terminal_id and z.side = s.side and z.pax_area = s.pax_area and geo.zone_is_current(z)
    and ve.is_active and ve.is_public and ve.min_age <= my_age
    and geo.venue_open_at(ve.id, now())
    and (partner.offer_open(o, ve.id, now()) or mine.id is not null)      -- a full offer stays listed for those holding one
  order by o.scope = 'traveller', 16, ve.name;
end $$;

-- "Get offer": a personal voucher for 2 hours, never past your free time.
create or replace function api.claim_offer(p_offer uuid, p_venue uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := core.require_active(); s trip.sessions := trip.current_session(uid); o partner.offers; p record;
begin
  if s.id is null then raise exception 'no_live_session'; end if;
  select * into o from partner.offers where id = p_offer for update;     -- one claim at a time per offer, for the caps
  if o.id is null or o.scope <> 'traveller' then raise exception 'offer_not_found'; end if;
  -- The same rules as the list: on your side of security, open now, running and under its caps.
  select x.voucher_id, x.left_for_you into p from api.perks() x where x.offer_id = p_offer and x.venue_id = p_venue;
  if not found then raise exception 'offer_not_here'; end if;
  if p.voucher_id is not null then return p.voucher_id; end if;
  if p.left_for_you < 1 then raise exception 'offer_limit'; end if;
  if s.free_until < now() + interval '10 minutes' then raise exception 'no_time'; end if;
  return partner.issue(o, p_venue, null, array[uid], tstzrange(now(), least(now() + interval '2 hours', s.free_until)));
end $$;

-- A voucher as one of its holders sees it. The state reads "expired" as soon as its window has passed.
create or replace function partner.voucher_json(v partner.vouchers, uid uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'voucher_id', v.id,
    'state', case when v.state = 'issued' and upper(v.redeemable) < now() then 'expired' else v.state::text end,
    'kind', partner.offer_kind(o),
    'title', o.title, 'terms', o.terms, 'value_type', o.value_type, 'value', o.value,
    'min_spend', o.min_spend, 'max_discount', o.max_discount, 'for_two', cardinality(v.holder_ids) = 2,
    'opens_at', lower(v.redeemable), 'ends_at', upper(v.redeemable), 'tz', a.tz,
    'ref', partner.voucher_ref(v), 'meetup_id', v.meetup_id, 'match_id', mu.match_id,
    'venue', jsonb_build_object('name', ve.name, 'zone_code', z.code, 'landmark', ve.landmark),
    'other_name', (select ops.name_in(m, social.other_member(m, uid)) from social.matches m where m.id = mu.match_id),
    'redemption', (select jsonb_build_object('bill', r.bill_amount, 'discount', r.discount_amount,
                            'pays', r.bill_amount - coalesce(r.discount_amount, 0), 'at', r.created_at)
                     from partner.redemptions r where r.voucher_id = v.id and r.voided_at is null))
  from partner.offers o
  join geo.venues ve on ve.id = v.venue_id
  join geo.zones z on z.id = ve.zone_id
  join geo.terminals t on t.id = z.terminal_id
  join geo.airports a on a.id = t.airport_id
  left join social.meetups mu on mu.id = v.meetup_id
  where o.id = v.offer_id;
$$;

create or replace function partner.my_voucher(p_voucher uuid, uid uuid) returns partner.vouchers
language plpgsql stable set search_path = '' as $$
declare v partner.vouchers;
begin
  select * into v from partner.vouchers where id = p_voucher and holder_ids @> array[uid];
  if v.id is null then raise exception 'voucher_not_found'; end if;
  return v;
end $$;

create or replace function api.voucher(p_voucher uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := core.require_active();
begin
  return partner.voucher_json(partner.my_voucher(p_voucher, uid), uid);
end $$;

-- Vouchers still to use, and ones used in the last two hours.
create or replace function api.my_vouchers() returns setof jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := core.require_active();
begin
  return query
  select partner.voucher_json(v, uid) from partner.vouchers v
  where v.holder_ids @> array[uid]
    and ((v.state = 'issued' and upper(v.redeemable) > now())
         or (v.state = 'redeemed' and exists (select 1 from partner.redemptions r where r.voucher_id = v.id
                                               and r.voided_at is null and r.created_at > now() - interval '2 hours')))
  order by v.created_at desc;
end $$;

-- The key the app draws the code from. Only inside the voucher's window, and only while you're
-- checked in to the place's terminal. server_now lets the app keep to the server's 30-second steps.
create or replace function api.voucher_key(p_voucher uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := core.require_active(); v partner.vouchers := partner.my_voucher(p_voucher, uid);
begin
  perform partner.assert_usable(v);
  if (trip.current_session(uid)).terminal_id is distinct from
     (select z.terminal_id from geo.venues ve join geo.zones z on z.id = ve.zone_id where ve.id = v.venue_id) then
    raise exception 'not_here'; end if;
  return jsonb_build_object('key', encode(partner.display_key(v), 'hex'), 'server_now', now());
end $$;

-- ---------------------------------------------------------------- meetups carry their voucher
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
                from core.profiles p where p.account_id = social.other_member(m, uid) and p.intent = m.intent),
    'voucher', (select jsonb_build_object('voucher_id', v.id, 'title', o.title, 'state', v.state)
                  from partner.vouchers v join partner.offers o on o.id = v.offer_id
                 where v.meetup_id = mu.id and v.state in ('issued', 'redeemed') order by v.created_at desc limit 1))
  from social.matches m
  join geo.venues ve on ve.id = mu.venue_id
  join geo.zones z on z.id = ve.zone_id
  where m.id = mu.match_id;
$$;

-- The meetup offer at a place for this pair, if one is running when the meetup starts.
create or replace function partner.meetup_offer(v uuid, at timestamptz, m social.matches) returns partner.offers
language sql stable set search_path = '' as $$
  select o.* from partner.offers o
  where o.scope in ('meetup_pair', 'hopover_perk') and m.intent = any(o.intents) and partner.offer_open(o, v, at)
    and partner.left_for(o, m.account_lo) > 0 and partner.left_for(o, m.account_hi) > 0
  order by o.funded_by = 'partner' desc, o.created_at limit 1;
$$;

-- Places for a meetup now carry the offer's title. An offer never moves a place up.
drop function api.meetup_options(uuid);
create function api.meetup_options(p_match uuid)
returns table (venue_id uuid, name text, category geo.venue_category, landmark text, zone_code text, seating_note text,
               walk_min int, open_now boolean, slots int[], offer text)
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
         geo.venue_open_at(ve.id, now()), sl.slots, (partner.meetup_offer(ve.id, now(), m)).title
  from geo.venues ve
  join geo.zones z on z.id = ve.zone_id
  cross join lateral (select array(select s from unnest(array[0, 15, 30]) s
                                   where social.meetup_fits(a, b, ve.id, now() + make_interval(mins => s))) slots) sl
  where z.terminal_id = a.terminal_id and cardinality(sl.slots) > 0
  order by 7, ve.name;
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

  -- One shared voucher if the place has a meetup offer running at the start (FR-12.5).
  o := partner.meetup_offer(mu.venue_id, mu.starts_at, m);
  if o.id is not null then
    perform 1 from partner.offers where id = o.id for update;            -- caps: one issue at a time per offer
    if partner.offer_open(o, mu.venue_id, mu.starts_at) then
      vid := partner.issue(o, mu.venue_id, mu.id, array[m.account_lo, m.account_hi],
                           tstzrange(mu.starts_at - interval '15 minutes', mu.starts_at + interval '60 minutes'));
    end if;
  end if;
  insert into ops.outbox (topic, dedupe_key, payload)
  values ('push.meetup_confirmed', 'meetup:'||p_meetup||':'||mu.version, jsonb_build_object('meetup_id', p_meetup)),
         ('safety.checkin', 'checkin:'||p_meetup||':'||mu.version, jsonb_build_object('meetup_id', p_meetup, 'at', mu.starts_at + interval '30 minutes'))
  on conflict (dedupe_key) do nothing;
  perform social.post_card(mu, uid, 'confirmed', 'confirmed the meetup at ' || (select name from geo.venues where id = mu.venue_id));
  return vid;
end $$;

-- ---------------------------------------------------------------- the counter (partner staff)
-- The caller's role at this outlet, or an error. Staff belong to the outlet's partner; a cashier can be
-- limited to some outlets.
create or replace function partner.staff_role(p_venue uuid) returns text
language plpgsql stable set search_path = '' as $$
declare r text;
begin
  select pu.role into r from partner.partner_users pu join geo.venues ve on ve.partner_id = pu.partner_id
   where pu.user_id = auth.uid() and ve.id = p_venue and (pu.venue_ids is null or p_venue = any(pu.venue_ids));
  if r is null then raise exception 'not_partner_staff' using errcode = '42501'; end if;
  return r;
end $$;

-- The outlets the signed-in staff member can redeem at.
create or replace function api.counter_outlets()
returns table (venue_id uuid, name text, zone_code text, partner text, role text)
language sql stable security definer set search_path = '' as $$
  select ve.id, ve.name, z.code, p.brand_name, pu.role
  from partner.partner_users pu
  join partner.partners p on p.id = pu.partner_id
  join geo.venues ve on ve.partner_id = pu.partner_id and (pu.venue_ids is null or ve.id = any(pu.venue_ids))
  join geo.zones z on z.id = ve.zone_id
  where pu.user_id = auth.uid() and ve.is_active
  order by ve.name;
$$;

-- Step 1: the scanned QR ("HOP1:<voucher id>:<code>") or the 6 typed characters. Returns the offer
-- to show before the bill is entered. A wrong code never says whether a voucher exists.
create or replace function api.check_voucher(p_value text, p_venue uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v partner.vouchers; o partner.offers; qr boolean := p_value like 'HOP1:%'; typed text; vid uuid;
begin
  perform partner.staff_role(p_venue);
  if qr then
    begin vid := split_part(p_value, ':', 2)::uuid; exception when others then raise exception 'code_not_valid'; end;
    typed := split_part(p_value, ':', 3);
    select * into v from partner.vouchers x where x.id = vid and x.venue_id = p_venue for update;
    if v.id is not null and not partner.code_ok(v, typed) then v := null; end if;
  else
    typed := upper(regexp_replace(p_value, '[^A-Za-z0-9]', '', 'g'));
    select * into v from partner.vouchers x
     where x.venue_id = p_venue and x.state = 'issued' and x.redeemable @> now() and partner.code_ok(x, typed)
     limit 1 for update;
  end if;
  if v.id is null then raise exception 'code_not_valid'; end if;
  perform partner.assert_usable(v);
  update partner.vouchers set checked_by = auth.uid(), checked_at = now(), checked_method = case when qr then 'qr' else 'code' end
   where id = v.id;
  select * into o from partner.offers where id = v.offer_id;
  return jsonb_build_object('voucher_id', v.id, 'title', o.title, 'terms', o.terms, 'value_type', o.value_type, 'value', o.value,
    'min_spend', o.min_spend, 'max_discount', o.max_discount, 'for_two', cardinality(v.holder_ids) = 2,
    'ends_at', upper(v.redeemable), 'ref', partner.voucher_ref(v), 'tz', partner.venue_tz(p_venue));
end $$;

-- Step 2: confirm with the bill (needed for percent and fixed-price offers). Only a voucher this staff
-- member checked in the last 5 minutes.
create or replace function api.redeem_voucher(p_voucher uuid, p_venue uuid, p_bill numeric)
returns table (redemption_id uuid, offer_title text, discount numeric, pays numeric, ref text)
language plpgsql security definer set search_path = '' as $$
declare staff uuid := auth.uid(); v partner.vouchers; o partner.offers; d numeric; fee numeric; rid uuid;
begin
  perform partner.staff_role(p_venue);
  select * into v from partner.vouchers where id = p_voucher and venue_id = p_venue for update;
  if v.id is null or v.checked_by is distinct from staff or v.checked_at < now() - interval '5 minutes' then
    raise exception 'check_again'; end if;
  perform partner.assert_usable(v);
  select * into o from partner.offers where id = v.offer_id;
  if o.value_type in ('percent', 'fixed_price') and (p_bill is null or p_bill <= 0) then raise exception 'bill_needed'; end if;
  if o.min_spend is not null and coalesce(p_bill, 0) < o.min_spend then raise exception 'below_min_spend'; end if;

  d := case o.value_type when 'percent' then round(p_bill * o.value / 100, 2)
                         when 'flat' then o.value
                         when 'fixed_price' then greatest(p_bill - o.value, 0) end;
  if o.max_discount is not null and d is not null then d := least(d, o.max_discount); end if;
  if p_bill is not null and d is not null then d := least(d, p_bill); end if;
  fee := case when o.funded_by = 'hopover' then 0
              when o.fee->>'type' = 'flat' then (o.fee->>'inr')::numeric
              when o.fee->>'type' = 'percent' then round(coalesce(p_bill, 0) * (o.fee->>'pct')::numeric / 100, 2) else 0 end;

  insert into partner.redemptions (voucher_id, venue_id, staff_user_id, method, bill_amount, discount_amount, fee_amount, currency)
  values (v.id, p_venue, staff, v.checked_method, p_bill, d, fee, o.currency) returning id into rid;
  update partner.vouchers set state = 'redeemed' where id = v.id;
  insert into finance.ledger (partner_id, source, source_id, amount, currency) values (o.partner_id, 'redemption', rid, fee, o.currency);
  insert into ops.outbox (topic, dedupe_key, payload)
  values ('push.voucher_redeemed', 'red:'||rid, jsonb_build_object('to', v.holder_ids, 'voucher', v.id, 'discount', d,
          'venue', (select name from geo.venues where id = p_venue)));
  return query select rid, o.title, d, p_bill - coalesce(d, 0), partner.voucher_ref(v);
end $$;

-- Undo a mistaken redemption within 10 minutes: the cashier who made it, or a manager or owner.
-- The voucher can be used again and the ledger row is reversed.
create or replace function api.void_redemption(p_redemption uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare r partner.redemptions; role text; o partner.offers;
begin
  select * into r from partner.redemptions where id = p_redemption for update;
  if r.id is null then raise exception 'not_found'; end if;
  role := partner.staff_role(r.venue_id);
  if role = 'cashier' and r.staff_user_id is distinct from auth.uid() then raise exception 'not_allowed'; end if;
  if r.voided_at is not null then raise exception 'already_voided'; end if;
  if r.created_at < now() - interval '10 minutes' then raise exception 'too_late'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'reason_needed'; end if;
  update partner.redemptions set voided_at = now(), void_reason = left(trim(p_reason), 200) where id = r.id;
  update partner.vouchers set state = 'issued', checked_by = null, checked_at = null where id = r.voucher_id;
  select o2.* into o from partner.offers o2 join partner.vouchers v on v.offer_id = o2.id where v.id = r.voucher_id;
  insert into finance.ledger (partner_id, source, source_id, amount, currency) values (o.partner_id, 'void', r.id, -r.fee_amount, r.currency);
  delete from ops.notifications where kind = 'perk' and ref = r.voucher_id::text;
end $$;

-- Today's redemptions at the outlet (airport time). No guest details: only the last 2 characters of the reference.
create or replace function api.counter_today(p_venue uuid)
returns table (redemption_id uuid, at timestamptz, title text, bill numeric, discount numeric, ref text, voided boolean, can_void boolean)
language plpgsql stable security definer set search_path = '' as $$
declare role text := partner.staff_role(p_venue); tz text := partner.venue_tz(p_venue);
begin
  return query
  select r.id, r.created_at, o.title, r.bill_amount, r.discount_amount, '··' || right(v.code, 2), r.voided_at is not null,
         r.voided_at is null and r.created_at > now() - interval '10 minutes' and (role <> 'cashier' or r.staff_user_id = auth.uid())
  from partner.redemptions r
  join partner.vouchers v on v.id = r.voucher_id
  join partner.offers o on o.id = v.offer_id
  where r.venue_id = p_venue and (r.created_at at time zone tz)::date = (now() at time zone tz)::date
  order by r.created_at desc;
end $$;

-- ---------------------------------------------------------------- redeemed → inbox, and live screens
-- The one router from outbox topics to inbox items (migration 0017), with the redeemed receipt added.
create or replace function ops.outbox_to_inbox() returns trigger
language plpgsql set search_path = '' as $$
declare m social.matches; msg social.messages; who uuid; other uuid; n int; d text;
begin
  if new.topic = 'push.like' then
    who := (new.payload->>'to')::uuid;
    if ops.wants(who, 'likes') then
      perform ops.notify(who, 'like', null,
        case when new.payload->>'intent' = 'networking' then 'New connection request' else 'Someone new liked you' end,
        'Open Likes to see who.', jsonb_build_object('intent', new.payload->>'intent'));
    end if;

  elsif new.topic = 'push.match' then
    select * into m from social.matches where id = (new.payload->>'match_id')::uuid;
    foreach who in array array[m.account_lo, m.account_hi] loop
      if ops.wants(who, 'matches') then
        other := social.other_member(m, who);
        perform ops.notify(who, 'match', m.id::text,
          case when m.intent = 'networking' then 'You and ' || ops.name_in(m, other) || ' connected'
               else 'You matched with ' || ops.name_in(m, other) end,
          'Say hi before your time runs out.', jsonb_build_object('match_id', m.id, 'intent', m.intent));
      end if;
    end loop;

  elsif new.topic = 'push.message' then
    select * into m from social.matches where id = (new.payload->>'match_id')::uuid;
    select * into msg from social.messages where match_id = m.id and seq = (new.payload->>'seq')::bigint;
    who := (new.payload->>'to')::uuid;
    if msg.kind = 'meetup_card' then
      -- Suggested, changed, confirmed or cancelled: one item per meetup, showing the latest.
      if ops.wants(who, 'meetups') then
        perform ops.notify(who, 'meetup', msg.payload->>'meetup_id', ops.name_in(m, msg.sender_id) || ' ' || msg.body,
          'Open the chat to see the meetup.', jsonb_build_object('match_id', m.id, 'meetup_id', msg.payload->>'meetup_id', 'seq', msg.seq));
      end if;
    elsif ops.wants(who, 'messages') then
      -- Still unread from before? Count on; otherwise start again at one.
      select (x.data->>'count')::int into n from ops.notifications x
       where x.account_id = who and x.kind = 'message' and x.ref = m.id::text and not ops.item_read(x);
      n := coalesce(n, 0) + 1;
      perform ops.notify(who, 'message', m.id::text, ops.name_in(m, msg.sender_id),
        case when n = 1 then 'New message' else n || ' new messages' end,
        jsonb_build_object('match_id', m.id, 'seq', msg.seq, 'count', n));
    end if;
  elsif new.topic = 'push.voucher_redeemed' then
    -- A receipt for both holders (plan 14).
    d := regexp_replace(new.payload->>'discount', '\.00$', '');
    for who in select x::uuid from jsonb_array_elements_text(new.payload->'to') x loop
      if ops.wants(who, 'perks') then
        perform ops.notify(who, 'perk', new.payload->>'voucher',
          case when d is null then 'Perk used at ' || (new.payload->>'venue') else '₹' || d || ' off at ' || (new.payload->>'venue') end,
          'Redeemed. Tap to see the receipt.', jsonb_build_object('voucher_id', new.payload->>'voucher'), now() + interval '7 days');
      end if;
    end loop;
  end if;
  return null;
end $$;

-- Any change of a voucher's state (redeemed, voided with its meetup, used again after a void, lapsed)
-- tells both holders' phones to look again, so an open voucher screen never shows a stale code.
create or replace function partner.voucher_changed() returns trigger
language plpgsql set search_path = '' as $$
begin
  perform social.nudge('user:' || h, 'inbox', '{}'::jsonb) from unnest(new.holder_ids) h;
  return null;
end $$;
create trigger voucher_changed after update of state on partner.vouchers
  for each row when (old.state is distinct from new.state) execute function partner.voucher_changed();

-- ---------------------------------------------------------------- grants
revoke all on function partner.code_at(bytea, bigint), partner.display_key(partner.vouchers), partner.step_now(),
  partner.code_ok(partner.vouchers, text), partner.venue_tz(uuid), partner.offer_open(partner.offers, uuid, timestamptz),
  partner.left_for(partner.offers, uuid), partner.issue(partner.offers, uuid, uuid, uuid[], tstzrange), partner.expire_vouchers(),
  partner.voucher_json(partner.vouchers, uuid), partner.my_voucher(uuid, uuid), partner.meetup_offer(uuid, timestamptz, social.matches),
  partner.staff_role(uuid), partner.voucher_ref(partner.vouchers), partner.offer_kind(partner.offers), partner.counts(partner.vouchers),
  partner.assert_usable(partner.vouchers), partner.voucher_changed() from public, anon, authenticated;
revoke all on function api.perks(), api.claim_offer(uuid, uuid), api.voucher(uuid), api.my_vouchers(), api.voucher_key(uuid),
  api.meetup_options(uuid), api.counter_outlets(), api.check_voucher(text, uuid), api.redeem_voucher(uuid, uuid, numeric),
  api.void_redemption(uuid, text), api.counter_today(uuid) from public, anon;
grant execute on function api.perks(), api.claim_offer(uuid, uuid), api.voucher(uuid), api.my_vouchers(), api.voucher_key(uuid),
  api.meetup_options(uuid), api.counter_outlets(), api.check_voucher(text, uuid), api.redeem_voucher(uuid, uuid, numeric),
  api.void_redemption(uuid, text), api.counter_today(uuid) to authenticated;
