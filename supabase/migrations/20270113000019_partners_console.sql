-- Hopover · partners, offers and counter staff in the staff console (HOP-143, the staff side of
-- HOP-130/132). Plan: docs/plans/14-perks-and-vouchers.md, PR #19.
--
-- Partner managers add partners, link their venues, invite counter staff by email and review offers.
-- An offer goes draft → waiting for review → live ⇄ paused → ended, or back to draft with a note, or
-- rejected. Editing an offer that has been live makes a new version (vouchers keep the version they
-- were issued under). Counter staff sign in with an email code; their invite becomes their role at
-- the partner on first sign-in. Every change is audited.

-- ---------------------------------------------------------------- schema
create table partner.invites (
  partner_id uuid not null references partner.partners(id) on delete cascade,
  email citext not null,
  role text not null check (role in ('owner', 'manager', 'cashier')),
  venue_ids uuid[],                                           -- null: every outlet of the partner
  invited_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  primary key (partner_id, email)
);
alter table partner.offers
  add column review_note text,
  add column was_live boolean not null default false,
  add column updated_at timestamptz not null default now();
create index if not exists venues_partner on geo.venues (partner_id) where partner_id is not null;
create index if not exists offers_partner on partner.offers (partner_id, state);

-- ---------------------------------------------------------------- helpers (private)
create or replace function core.require_partner_staff() returns uuid
language sql stable security definer set search_path = '' as $$
  select core.require_staff(array['partner_manager']::ops.staff_role[]);
$$;

create or replace function core.valid_email(t text) returns boolean
language sql immutable set search_path = '' as $$ select coalesce(t, '') ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' $$;

-- Words that make an offer signal who's dating: offers stay neutral (kit board Admin-offer-review).
create or replace function partner.dating_words(t text) returns text[]
language sql immutable set search_path = '' as $$
  select coalesce(array_agg(distinct lower(m[1])), '{}')
  from regexp_matches(coalesce(t, ''), '\m(first date|date night|dating|romantic|romance|flirt\w*|singles?|couples?|hook ?up|love|crush|tinder)\M', 'gi') m;
$$;

-- What a reviewer checks before approving. Each line: ok or not, and what it says.
create or replace function partner.offer_checks(o partner.offers) returns jsonb
language sql stable set search_path = '' as $$
  with c as (
    select partner.dating_words(o.title || ' ' || o.terms) words,
           char_length(btrim(o.terms)) >= 10 terms_ok,
           (select (rate_card->>'per_redemption_inr')::numeric from partner.partners where id = o.partner_id) rate,
           (select string_agg(v.name, ', ' order by v.name) from partner.offer_venues ov join geo.venues v on v.id = ov.venue_id where ov.offer_id = o.id) places),
  f as (select c.*, o.funded_by = 'hopover' or c.rate is null or o.fee = jsonb_build_object('type', 'flat', 'inr', c.rate) fee_ok,
               o.total_cap is not null or o.daily_cap is not null capped from c)
  select jsonb_build_array(
    jsonb_build_object('ok', cardinality(words) = 0, 'text', case when cardinality(words) = 0 then 'Plain wording, no dating or flirting language'
      else 'Dating language to remove before approving: ' || array_to_string(words, ', ') end),
    jsonb_build_object('ok', terms_ok, 'text', case when terms_ok then 'Terms say what the offer covers'
      else 'Terms are missing or too short: say what it covers and any limits' end),
    jsonb_build_object('ok', fee_ok, 'text', case when o.funded_by = 'hopover' then 'Funded by Hopover: no fee'
      when rate is null then 'No rate card on file for this partner'
      when fee_ok then 'Fee matches the rate card (₹' || rate || ' per redemption)'
      else 'Fee differs from the rate card (₹' || rate || ' per redemption)' end),
    jsonb_build_object('ok', capped, 'text', case when capped
      then 'Capped' || coalesce(' · ' || o.daily_cap || ' a day', '') || coalesce(' · ' || o.total_cap || ' in all', '')
      else 'No cap: it runs until it ends' end),
    jsonb_build_object('ok', places is not null, 'text', coalesce('Runs at ' || places, 'Pick at least one place')))
  from f;
$$;

create or replace function partner.offer_json(o partner.offers) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'id', o.id, 'partner_id', o.partner_id, 'partner', p.brand_name, 'scope', o.scope, 'title', o.title, 'terms', o.terms,
    'value_type', o.value_type, 'value', o.value, 'min_spend', o.min_spend, 'max_discount', o.max_discount, 'intents', o.intents,
    'valid_from', lower(o.valid), 'valid_to', upper(o.valid), 'hours', o.hours, 'per_user_limit', o.per_user_limit,
    'daily_cap', o.daily_cap, 'total_cap', o.total_cap, 'funded_by', o.funded_by, 'fee', o.fee, 'featured', o.is_featured,
    'state', o.state, 'version', o.version, 'review_note', o.review_note, 'updated_at', o.updated_at, 'created_at', o.created_at,
    'venue_ids', (select coalesce(jsonb_agg(ov.venue_id), '[]') from partner.offer_venues ov where ov.offer_id = o.id),
    'venues', (select coalesce(jsonb_agg(v.name order by v.name), '[]') from partner.offer_venues ov join geo.venues v on v.id = ov.venue_id where ov.offer_id = o.id),
    'issued', u.issued, 'redeemed', u.redeemed)
  from partner.partners p,
       lateral (select count(distinct x.id) issued, count(r.id) redeemed from partner.vouchers x
                left join partner.redemptions r on r.voucher_id = x.id and r.voided_at is null where x.offer_id = o.id) u
  where p.id = o.partner_id;
$$;

-- ---------------------------------------------------------------- partners
-- Partners with their venues, staff and offers, and the venues in your airports they can be linked to.
create or replace function staff.partners() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := core.require_partner_staff(); scope uuid[] := core.staff_airports(uid);
begin
  return jsonb_build_object(
    'partners', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', p.id, 'legal_name', p.legal_name, 'brand_name', p.brand_name, 'kind', p.kind, 'billing_email', p.billing_email,
        'contract_ref', p.contract_ref, 'per_redemption_inr', p.rate_card->>'per_redemption_inr', 'kyc_state', p.kyc_state, 'state', p.state,
        'venue_ids', (select coalesce(jsonb_agg(v.id), '[]') from geo.venues v where v.partner_id = p.id),
        'users', (select coalesce(jsonb_agg(u order by u->>'email'), '[]') from (
            select jsonb_build_object('email', au.email, 'role', pu.role, 'venue_ids', pu.venue_ids, 'pending', false) u
              from partner.partner_users pu join auth.users au on au.id = pu.user_id where pu.partner_id = p.id
            union all
            select jsonb_build_object('email', i.email, 'role', i.role, 'venue_ids', i.venue_ids, 'pending', true)
              from partner.invites i where i.partner_id = p.id) x),
        'offers', (select jsonb_build_object('live', count(*) filter (where o.state = 'live'), 'waiting', count(*) filter (where o.state = 'pending_review'),
                                             'all', count(*)) from partner.offers o where o.partner_id = p.id))
        order by p.brand_name), '[]') from partner.partners p),
    'venues', (select coalesce(jsonb_agg(jsonb_build_object('id', v.id, 'name', v.name, 'where', a.iata || ' ' || t.code || ' · Zone ' || z.code,
                 'partner_id', v.partner_id) order by a.iata, t.code, z.sort, v.name), '[]')
               from geo.venues v join geo.zones z on z.id = v.zone_id join geo.terminals t on t.id = z.terminal_id join geo.airports a on a.id = t.airport_id
               where v.is_active and v.category <> 'landmark' and (scope is null or a.id = any(scope))));
end $$;

create or replace function staff.save_partner(p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := core.require_partner_staff(); pid uuid := nullif(p->>'id', '')::uuid;
        brand text := btrim(coalesce(p->>'brand_name', '')); legal text := btrim(coalesce(p->>'legal_name', ''));
        mail text := btrim(coalesce(p->>'billing_email', '')); fee numeric := nullif(p->>'per_redemption_inr', '')::numeric;
begin
  if char_length(brand) not between 2 and 60 or char_length(legal) not between 2 and 120 then raise exception 'bad_partner_name'; end if;
  if not core.valid_email(mail) then raise exception 'bad_email'; end if;
  if coalesce(p->>'kind', 'venue') not in ('venue', 'concessionaire', 'travel', 'airport_operator') then raise exception 'bad_kind'; end if;
  if fee is not null and fee not between 0 and 1000 then raise exception 'bad_fee'; end if;
  if pid is null then
    insert into partner.partners (legal_name, brand_name, kind, billing_email, contract_ref, rate_card)
    values (legal, brand, coalesce(p->>'kind', 'venue'), mail, nullif(btrim(p->>'contract_ref'), ''),
            case when fee is null then '{}'::jsonb else jsonb_build_object('per_redemption_inr', fee) end)
    returning id into pid;
  else
    update partner.partners set legal_name = legal, brand_name = brand, kind = coalesce(p->>'kind', kind), billing_email = mail,
           contract_ref = nullif(btrim(p->>'contract_ref'), ''),
           rate_card = case when fee is null then rate_card - 'per_redemption_inr' else rate_card || jsonb_build_object('per_redemption_inr', fee) end
     where id = pid;
    if not found then raise exception 'no_partner'; end if;
  end if;
  perform core.staff_audit(uid, 'partner_saved', 'partner:' || pid, null, p - 'id');
  return pid;
end $$;

-- Links a venue in your airports to the partner, or unlinks it. A venue has one partner at most.
create or replace function staff.set_partner_venue(p_partner uuid, p_venue uuid, p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := core.require_partner_staff(); cur uuid;
begin
  if not exists (select 1 from partner.partners where id = p_partner) then raise exception 'no_partner'; end if;
  perform core.require_zone(uid, (select zone_id from geo.venues where id = p_venue));
  select partner_id into cur from geo.venues where id = p_venue for update;
  if p_on then
    if cur is not null and cur <> p_partner then raise exception 'venue_taken'; end if;
    update geo.venues set partner_id = p_partner, updated_at = now() where id = p_venue;
  elsif cur = p_partner then
    update geo.venues set partner_id = null, updated_at = now() where id = p_venue;
    delete from partner.offer_venues ov using partner.offers o where ov.offer_id = o.id and o.partner_id = p_partner and ov.venue_id = p_venue;
    -- An offer left with no places can't be used anywhere: it ends.
    update partner.offers o set state = 'ended', updated_at = now()
     where o.partner_id = p_partner and o.state not in ('ended', 'rejected')
       and not exists (select 1 from partner.offer_venues ov where ov.offer_id = o.id);
  end if;
  perform core.staff_audit(uid, case when p_on then 'partner_venue_linked' else 'partner_venue_unlinked' end, 'partner:' || p_partner, null,
                           jsonb_build_object('venue', p_venue));
end $$;

-- Counter staff by email. Someone who has signed in before gets the role at once; anyone else gets it
-- the first time they sign in to the counter page (api.counter_claim).
create or replace function staff.invite_partner_user(p_partner uuid, p_email text, p_role text, p_venues uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := core.require_partner_staff(); mail text := lower(btrim(coalesce(p_email, ''))); who uuid;
        vs uuid[] := nullif(p_venues, '{}');
begin
  if not exists (select 1 from partner.partners where id = p_partner) then raise exception 'no_partner'; end if;
  if not core.valid_email(mail) then raise exception 'bad_email'; end if;
  if p_role not in ('owner', 'manager', 'cashier') then raise exception 'bad_role'; end if;
  if vs is not null and exists (select 1 from unnest(vs) v where not exists (select 1 from geo.venues ve where ve.id = v and ve.partner_id = p_partner)) then
    raise exception 'bad_outlets'; end if;
  select id into who from auth.users where email = mail;
  if exists (select 1 from ops.staff s where s.user_id = who) then raise exception 'staff_email'; end if;
  if who is not null then
    insert into partner.partner_users (partner_id, user_id, role, venue_ids) values (p_partner, who, p_role, vs)
    on conflict (partner_id, user_id) do update set role = excluded.role, venue_ids = excluded.venue_ids;
  else
    insert into partner.invites (partner_id, email, role, venue_ids, invited_by) values (p_partner, mail, p_role, vs, uid)
    on conflict (partner_id, email) do update set role = excluded.role, venue_ids = excluded.venue_ids, invited_by = uid, created_at = now();
  end if;
  perform core.staff_audit(uid, 'partner_user_invited', 'partner:' || p_partner, null, jsonb_build_object('email', mail, 'role', p_role, 'venues', vs));
end $$;

create or replace function staff.remove_partner_user(p_partner uuid, p_email text) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := core.require_partner_staff(); mail text := lower(btrim(coalesce(p_email, '')));
begin
  delete from partner.invites where partner_id = p_partner and email = mail;
  delete from partner.partner_users pu using auth.users u where pu.user_id = u.id and pu.partner_id = p_partner and u.email = mail;
  perform core.staff_audit(uid, 'partner_user_removed', 'partner:' || p_partner, null, jsonb_build_object('email', mail));
end $$;

-- ---------------------------------------------------------------- offers
-- waiting: for review; live: live and paused; drafts: drafts and rejected; ended.
create or replace function staff.offers(p_tab text default 'waiting') returns setof jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform core.require_partner_staff();
  return query select partner.offer_json(o) from partner.offers o
  where case p_tab when 'waiting' then o.state = 'pending_review' when 'live' then o.state in ('live', 'paused')
                   when 'drafts' then o.state in ('draft', 'rejected') when 'ended' then o.state = 'ended' else true end
  order by o.updated_at desc;
end $$;

create or replace function staff.offer(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare o partner.offers;
begin
  perform core.require_partner_staff();
  select * into o from partner.offers where id = p_id;
  if o.id is null then raise exception 'no_offer'; end if;
  return partner.offer_json(o) || jsonb_build_object('checks', partner.offer_checks(o),
    'partner_stats', (select jsonb_build_object(
        'approved', count(*) filter (where x.state in ('live', 'paused', 'ended')), 'offers', count(*),
        'redemptions_30d', (select count(*) from partner.redemptions r join partner.vouchers v on v.id = r.voucher_id
                             join partner.offers o2 on o2.id = v.offer_id
                            where o2.partner_id = o.partner_id and r.voided_at is null and r.created_at > now() - interval '30 days'))
      from partner.offers x where x.partner_id = o.partner_id));
end $$;

-- Creates or edits an offer; it goes back to draft. An offer that has been live gets a new version.
-- p: partner_id, scope, title, terms, value_type, value, min_spend, max_discount, intents, valid_from,
-- valid_to, hours, per_user_limit, daily_cap, total_cap, funded_by, fee_inr, featured, venue_ids.
create or replace function staff.save_offer(p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := core.require_partner_staff(); the_id uuid := nullif(p->>'id', '')::uuid; o partner.offers;
        pid uuid := (p->>'partner_id')::uuid; vt partner.value_type := (p->>'value_type')::partner.value_type;
        val numeric := nullif(p->>'value', '')::numeric; ttl text := btrim(coalesce(p->>'title', ''));
        -- a Hopover perk is always paid for by Hopover
        hopover boolean := coalesce(p->>'funded_by', 'partner') = 'hopover' or p->>'scope' = 'hopover_perk';
        vs uuid[] := array(select jsonb_array_elements_text(coalesce(p->'venue_ids', '[]'))::uuid);
        win tstzrange; fee_j jsonb;
begin
  if not exists (select 1 from partner.partners where id = pid) then raise exception 'no_partner'; end if;
  if char_length(ttl) not between 3 and 60 then raise exception 'bad_title'; end if;
  if (p->>'scope') not in ('meetup_pair', 'traveller', 'hopover_perk') then raise exception 'bad_scope'; end if;
  if (vt = 'percent' and (val is null or val not between 1 and 90)) or (vt in ('flat', 'fixed_price') and (val is null or val <= 0)) then
    raise exception 'bad_value'; end if;
  begin win := tstzrange((p->>'valid_from')::timestamptz, (p->>'valid_to')::timestamptz);
  exception when others then raise exception 'bad_dates'; end;
  if lower(win) is null or upper(win) is null or upper(win) <= lower(win) or upper(win) <= now() then raise exception 'bad_dates'; end if;
  if p->'hours' is not null and jsonb_typeof(p->'hours') <> 'null' and (jsonb_typeof(p->'hours') <> 'array' or exists (
       select 1 from jsonb_array_elements(p->'hours') h
       where jsonb_typeof(h->'dow') <> 'array' or (h->>'from') !~ '^\d\d:\d\d$' or (h->>'to') !~ '^\d\d:\d\d$'
          or (h->>'to') <= (h->>'from') or exists (select 1 from jsonb_array_elements_text(h->'dow') d where d !~ '^[0-6]$'))) then
    raise exception 'bad_hours'; end if;
  if cardinality(vs) = 0 or exists (select 1 from unnest(vs) v where not exists (select 1 from geo.venues ve where ve.id = v and ve.partner_id = pid)) then
    raise exception 'bad_outlets'; end if;
  fee_j := case when hopover then jsonb_build_object('type', 'flat', 'inr', 0)
              else jsonb_build_object('type', 'flat', 'inr', coalesce(nullif(p->>'fee_inr', '')::numeric,
                     (select (rate_card->>'per_redemption_inr')::numeric from partner.partners where id = pid), 0)) end;

  if the_id is null then
    insert into partner.offers (partner_id, scope, title, terms, value_type, value, min_spend, max_discount, intents, valid, hours,
                                per_user_limit, daily_cap, total_cap, funded_by, fee, is_featured, state)
    values (pid, (p->>'scope')::partner.offer_scope, ttl, btrim(coalesce(p->>'terms', '')), vt, case when vt = 'freebie' then null else val end,
            nullif(p->>'min_spend', '')::numeric, nullif(p->>'max_discount', '')::numeric,
            coalesce((select array_agg(i::core.intent) from jsonb_array_elements_text(p->'intents') i), '{dating,networking}'),
            win, nullif(p->'hours', 'null'::jsonb), coalesce(nullif(p->>'per_user_limit', '')::smallint, 1),
            nullif(p->>'daily_cap', '')::int, nullif(p->>'total_cap', '')::int, case when hopover then 'hopover' else 'partner' end, fee_j,
            coalesce((p->>'featured')::boolean, false), 'draft')
    returning * into o;
  else
    select * into o from partner.offers where id = the_id for update;
    if o.id is null then raise exception 'no_offer'; end if;
    if o.state in ('live', 'ended') then raise exception 'offer_locked'; end if;   -- pause a live offer before changing it
    update partner.offers set partner_id = pid, scope = (p->>'scope')::partner.offer_scope, title = ttl, terms = btrim(coalesce(p->>'terms', '')),
           value_type = vt, value = case when vt = 'freebie' then null else val end,
           min_spend = nullif(p->>'min_spend', '')::numeric, max_discount = nullif(p->>'max_discount', '')::numeric,
           intents = coalesce((select array_agg(i::core.intent) from jsonb_array_elements_text(p->'intents') i), intents),
           valid = win, hours = nullif(p->'hours', 'null'::jsonb), per_user_limit = coalesce(nullif(p->>'per_user_limit', '')::smallint, per_user_limit),
           daily_cap = nullif(p->>'daily_cap', '')::int, total_cap = nullif(p->>'total_cap', '')::int,
           funded_by = case when hopover then 'hopover' else 'partner' end, fee = fee_j, is_featured = coalesce((p->>'featured')::boolean, is_featured),
           version = version + case when was_live then 1 else 0 end, state = 'draft', updated_at = now()
     where id = the_id returning * into o;
    delete from partner.offer_venues where offer_id = o.id;
  end if;
  insert into partner.offer_venues (offer_id, venue_id) select o.id, v from unnest(vs) v;
  perform core.staff_audit(uid, 'offer_saved', 'offer:' || o.id, null, p - 'id');
  return o.id;
end $$;

-- submit, approve, changes (back to draft with a note), reject, pause, resume, end.
create or replace function staff.offer_action(p_id uuid, p_action text, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := core.require_partner_staff(); o partner.offers; to_state partner.offer_state; note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  select * into o from partner.offers where id = p_id for update;
  if o.id is null then raise exception 'no_offer'; end if;
  to_state := case
    when p_action = 'submit' and o.state in ('draft', 'rejected') then 'pending_review'
    when p_action = 'approve' and o.state = 'pending_review' then 'live'
    when p_action = 'changes' and o.state = 'pending_review' then 'draft'
    when p_action = 'reject' and o.state = 'pending_review' then 'rejected'
    when p_action = 'pause' and o.state = 'live' then 'paused'
    when p_action = 'resume' and o.state = 'paused' then 'live'
    when p_action = 'end' and o.state in ('live', 'paused', 'draft', 'rejected') then 'ended' end;
  if to_state is null then raise exception 'bad_step'; end if;
  if p_action in ('changes', 'reject') and note is null then raise exception 'note_required'; end if;
  update partner.offers set state = to_state, updated_at = now(),
         review_note = case when p_action in ('approve', 'changes', 'reject') then note else review_note end,
         reviewed_by = case when p_action in ('approve', 'changes', 'reject') then uid else reviewed_by end,
         was_live = was_live or to_state = 'live'
   where id = o.id;
  perform core.staff_audit(uid, 'offer_' || p_action, 'offer:' || o.id, note, jsonb_build_object('from', o.state, 'to', to_state));
end $$;


-- ---------------------------------------------------------------- the discount, in one place
-- What an offer takes off a bill (null for a freebie, or a percent or fixed-price offer without a bill).
create or replace function partner.discount(o partner.offers, bill numeric) returns numeric
language sql immutable set search_path = '' as $$
  select least(d, coalesce(o.max_discount, d), coalesce(bill, d))
  from (select case o.value_type when 'percent' then round(bill * o.value / 100, 2)
                                 when 'flat' then o.value
                                 when 'fixed_price' then greatest(bill - o.value, 0) end d) x;
$$;

-- What the counter shows before confirming: the same sum the redemption makes. Only for a voucher this
-- staff member has just checked.
create or replace function api.preview_redemption(p_voucher uuid, p_venue uuid, p_bill numeric) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v partner.vouchers; o partner.offers; d numeric;
begin
  perform partner.staff_role(p_venue);
  select * into v from partner.vouchers where id = p_voucher and venue_id = p_venue;
  if v.id is null or v.checked_by is distinct from auth.uid() or v.checked_at < now() - interval '5 minutes' then raise exception 'check_again'; end if;
  select * into o from partner.offers where id = v.offer_id;
  d := partner.discount(o, p_bill);
  return jsonb_build_object('discount', d, 'pays', p_bill - coalesce(d, 0));
end $$;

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

  d := partner.discount(o, p_bill);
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
-- ---------------------------------------------------------------- counter staff: claim an invite
-- After the counter page's email sign-in: invites for this email become roles at those partners.
create or replace function api.counter_claim() returns int
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); mail text; n int;
begin
  if uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  select lower(email) into mail from auth.users where id = uid;   -- invites are stored lower-case
  if mail is null then return 0; end if;
  insert into partner.partner_users (partner_id, user_id, role, venue_ids)
  select i.partner_id, uid, i.role, i.venue_ids from partner.invites i where i.email = mail
  on conflict (partner_id, user_id) do update set role = excluded.role, venue_ids = excluded.venue_ids;
  get diagnostics n = row_count;
  delete from partner.invites where email = mail;
  return n;
end $$;

-- ---------------------------------------------------------------- grants
revoke all on function core.require_partner_staff(), partner.dating_words(text), partner.offer_checks(partner.offers),
  partner.offer_json(partner.offers), partner.discount(partner.offers, numeric), core.valid_email(text) from public, anon, authenticated;
revoke all on function staff.partners(), staff.save_partner(jsonb), staff.set_partner_venue(uuid, uuid, boolean),
  staff.invite_partner_user(uuid, text, text, uuid[]), staff.remove_partner_user(uuid, text), staff.offers(text), staff.offer(uuid),
  staff.save_offer(jsonb), staff.offer_action(uuid, text, text), api.counter_claim(), api.preview_redemption(uuid, uuid, numeric) from public, anon;
grant execute on function staff.partners(), staff.save_partner(jsonb), staff.set_partner_venue(uuid, uuid, boolean),
  staff.invite_partner_user(uuid, text, text, uuid[]), staff.remove_partner_user(uuid, text), staff.offers(text), staff.offer(uuid),
  staff.save_offer(jsonb), staff.offer_action(uuid, text, text), api.counter_claim(), api.preview_redemption(uuid, uuid, numeric) to authenticated;
