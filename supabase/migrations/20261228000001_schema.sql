-- Hopover · logical schema v1 (Supabase Postgres 17 + PostGIS)
-- Rule: tables live in private schemas; clients only reach the `api` schema
-- (security-definer RPCs with explicit caller checks) plus a few RLS-guarded views.
-- All times are timestamptz (UTC). Airport-local display uses airports.tz.

create extension if not exists postgis    with schema extensions;
create extension if not exists pgcrypto   with schema extensions;
create extension if not exists citext     with schema extensions;
create extension if not exists btree_gist with schema extensions;
set search_path = public, extensions;

create schema if not exists core;     -- accounts, profiles, media, consents, devices
create schema if not exists geo;      -- airports, terminals, zones, venues
create schema if not exists trip;     -- airport sessions and private travel data
create schema if not exists social;   -- likes, matches, messages, meetups, blocks
create schema if not exists safety;   -- verification, reports, cases, enforcement
create schema if not exists partner;  -- partners, offers, vouchers, redemptions
create schema if not exists finance;  -- ledger, invoices, referrals
create schema if not exists ops;      -- staff, audit, outbox, flags, notifications
create schema if not exists api;      -- the only schema exposed to clients

-- ---------------------------------------------------------------- enums
create type core.account_state   as enum ('onboarding','active','paused','suspended','banned','deleting','deleted');
create type core.intent          as enum ('dating','networking');
create type core.gender          as enum ('woman','man','nonbinary','other');
create type core.media_state     as enum ('uploading','pending_review','approved','rejected','removed');
create type core.consent_purpose as enum ('location_checkin','selfie_verification','personalisation','analytics','marketing','same_flight');
create type geo.security_side    as enum ('landside','airside');
create type geo.pax_area       as enum ('domestic','international','mixed');
create type geo.venue_category   as enum ('cafe','restaurant','bar','lounge','retail','wellness','service','landmark');
create type trip.session_state   as enum ('active','hidden','ended','expired');
create type social.like_state    as enum ('pending','matched','passed','expired','withdrawn');
create type social.like_kind     as enum ('profile','photo','prompt','intro');
create type social.match_state   as enum ('active','unmatched','blocked','closed');
create type social.meetup_state  as enum ('proposed','confirmed','cancelled','completed','expired');
create type safety.report_reason as enum ('fake_profile','inappropriate_messages','unsafe','under_18','images_of_me','spam_selling','other');
create type safety.case_state    as enum ('open','in_review','actioned','dismissed','escalated');
create type safety.action_kind   as enum ('warn','hide_content','suspend','ban','restore','escalate_legal');
create type partner.offer_state  as enum ('draft','pending_review','live','paused','ended','rejected');
create type partner.offer_scope  as enum ('meetup_pair','traveller','hopover_perk','travel_referral');
create type partner.value_type   as enum ('percent','flat','fixed_price','freebie');
create type partner.voucher_state as enum ('issued','redeemed','voided','expired');
create type ops.staff_role       as enum ('support','moderator','operations','partner_manager','finance','admin');

-- ================================================================ CORE
create table core.accounts (
  id               uuid primary key references auth.users(id) on delete cascade,
  state            core.account_state not null default 'onboarding',
  phone_e164_hash  bytea unique,                       -- HMAC(phone) for ban checks; phone itself lives in auth.users
  birth_date       date not null,
  country_code     char(2) not null default 'IN',
  locale           text not null default 'en-IN',
  is_selfie_verified boolean not null default false,
  selfie_verified_at timestamptz,
  is_work_verified boolean not null default false,
  house_rules_version int,
  house_rules_accepted_at timestamptz,
  rules_reminded_at timestamptz,                       -- shown at least every 3 months
  onboarding_step  smallint not null default 1,
  deletion_requested_at timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint adult check (birth_date <= (now() at time zone 'utc')::date - interval '18 years')
);

create table core.profiles (                           -- one per account per intent
  id            uuid primary key default gen_random_uuid(),
  account_id    uuid not null references core.accounts(id) on delete cascade,
  intent        core.intent not null,
  first_name    text not null check (char_length(first_name) between 1 and 30),
  headline      text check (char_length(headline) <= 80),     -- "Product designer · St Petersburg"
  home_city     text,
  gender        core.gender,                                  -- dating only
  show_me       core.gender[],                                -- dating preference
  age_min       smallint check (age_min >= 18),
  age_max       smallint check (age_max <= 99),
  languages     text[] not null default '{}',
  -- networking-only
  role_title    text, industry text, company_name text, show_company boolean not null default false,
  can_help_with text[] not null default '{}', looking_for text[] not null default '{}',
  is_visible    boolean not null default true,             -- "Show me in Dating/Networking"
  verified_only_visibility boolean not null default false, -- "Who can see me: verified only"
  version       int not null default 1,
  completeness  smallint not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (account_id, intent)
);

create table core.profile_media (
  id          uuid primary key default gen_random_uuid(),
  profile_id  uuid not null references core.profiles(id) on delete cascade,
  storage_key text not null,                 -- private bucket key, EXIF stripped
  position    smallint not null check (position between 0 and 5),
  state       core.media_state not null default 'uploading',
  caption     text check (char_length(caption) <= 80),
  face_score  real, moderation_score jsonb,
  version     int not null default 1,
  created_at  timestamptz not null default now()
);
create unique index on core.profile_media (profile_id, position) where state in ('pending_review','approved');

create table core.prompt_catalogue (
  id        smallserial primary key,
  intent    core.intent, category text not null,   -- dating | networking | travel
  text      text not null, version int not null default 1, is_active boolean not null default true
);

create table core.profile_prompts (
  id          uuid primary key default gen_random_uuid(),
  profile_id  uuid not null references core.profiles(id) on delete cascade,
  prompt_id   smallint not null references core.prompt_catalogue(id),
  answer      text not null check (char_length(answer) between 1 and 150),
  position    smallint not null check (position between 0 and 2),
  version     int not null default 1,
  unique (profile_id, position)
);

create table core.experience (                       -- networking experience lines
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references core.profiles(id) on delete cascade,
  period text not null, title text not null, detail text, position smallint not null
);

create table core.consents (                         -- append-only history (DPDP)
  id         bigserial primary key,
  account_id uuid not null references core.accounts(id) on delete cascade,
  purpose    core.consent_purpose not null,
  granted    boolean not null,
  notice_version int not null,
  source     text not null default 'app',
  created_at timestamptz not null default now()
);
create index on core.consents (account_id, purpose, created_at desc);

create table core.devices (
  id          uuid primary key default gen_random_uuid(),
  account_id  uuid not null references core.accounts(id) on delete cascade,
  platform    text not null check (platform in ('ios','android')),
  push_token  text, app_version text, device_hash bytea,   -- for ban evasion checks
  last_seen_at timestamptz not null default now(),
  unique (account_id, device_hash)
);

create table core.settings (
  account_id uuid primary key references core.accounts(id) on delete cascade,
  theme text not null default 'system' check (theme in ('system','light','dark')),
  reduced_motion boolean not null default false,
  text_size text not null default 'default',
  time_format text not null default '24h', units text not null default 'metric',
  notify jsonb not null default '{"likes":true,"matches":true,"messages":true,"meetups":true,"time":true}'
);

-- ================================================================ GEO (curated reference data)
create table geo.airports (
  id       uuid primary key default gen_random_uuid(),
  iata     char(3) not null unique, icao char(4),
  name     text not null, city text not null, country_code char(2) not null,
  tz       text not null,                                     -- 'Asia/Kolkata'
  geofence geography(multipolygon, 4326) not null,
  is_live  boolean not null default false,                    -- kill switch per airport
  emergency_number text not null default '112'
);
create index on geo.airports using gist (geofence);

create table geo.terminals (
  id uuid primary key default gen_random_uuid(),
  airport_id uuid not null references geo.airports(id),
  code text not null, name text not null,
  geofence geography(multipolygon, 4326) not null,
  unique (airport_id, code)
);
create index on geo.terminals using gist (geofence);

create table geo.zones (
  id uuid primary key default gen_random_uuid(),
  terminal_id uuid not null references geo.terminals(id),
  side geo.security_side not null,
  pax_area geo.pax_area not null default 'domestic',          -- airside dom/intl never mix
  code text not null, label text not null,                    -- 'B', 'Cafés'
  area geography(polygon, 4326),                              -- optional, for zone-change hints
  sort smallint not null default 0,
  unique (terminal_id, side, code)
);

create table geo.walk_times (                                 -- zone-to-zone minutes, curated
  from_zone uuid references geo.zones(id), to_zone uuid references geo.zones(id),
  minutes smallint not null, primary key (from_zone, to_zone)
);

create table geo.venues (
  id uuid primary key default gen_random_uuid(),
  zone_id uuid not null references geo.zones(id),
  name text not null, brand text,
  category geo.venue_category not null,
  landmark text,                                              -- 'near the bookshop'
  walk_minutes_in_zone smallint not null default 2,
  price_band smallint check (price_band between 1 and 4),
  seating_note text,                                          -- 'Quiet seating'
  min_age smallint not null default 0,                        -- bars: 21/25 by state law
  is_meetup_eligible boolean not null default true,
  is_public boolean not null default true,
  photo_keys text[] not null default '{}',
  fssai_no text,
  partner_id uuid,                                            -- fk added below
  is_active boolean not null default true,
  updated_at timestamptz not null default now()
);
create index on geo.venues (zone_id) where is_active;

create table geo.venue_hours (
  venue_id uuid references geo.venues(id) on delete cascade,
  dow smallint check (dow between 0 and 6), opens time, closes time, -- closes < opens = past midnight
  primary key (venue_id, dow, opens)
);
create table geo.venue_closures (
  venue_id uuid references geo.venues(id) on delete cascade,
  during tstzrange not null, reason text,
  exclude using gist (venue_id with =, during with &&)
);

create table geo.help_desks (
  id uuid primary key default gen_random_uuid(),
  zone_id uuid not null references geo.zones(id),
  kind text not null,                                         -- 'airport_police','medical','info'
  landmark text not null, phone text
);

-- ================================================================ TRIP (restricted)
create table trip.sessions (
  id           uuid primary key default gen_random_uuid(),
  account_id   uuid not null references core.accounts(id) on delete cascade,
  airport_id   uuid not null references geo.airports(id),
  terminal_id  uuid not null references geo.terminals(id),
  zone_id      uuid not null references geo.zones(id),
  side         geo.security_side not null,
  pax_area     geo.pax_area not null,
  state        trip.session_state not null default 'active',
  live_intents core.intent[] not null,
  verified_at  timestamptz not null,                          -- last successful geofence check
  verify_accuracy_m real,                                     -- coarse, no coordinates kept
  free_until   timestamptz not null,                          -- user-confirmed, before boarding
  hard_expires_at timestamptz not null,                       -- server cap (6 h)
  hidden_at    timestamptz,
  ended_at     timestamptz,
  created_at   timestamptz not null default now(),
  check (free_until <= hard_expires_at)
);
-- one live session per account
create unique index one_live_session on trip.sessions (account_id) where state in ('active','hidden');
-- discovery index: who is live in this terminal side right now
create index sessions_discovery on trip.sessions (terminal_id, side, pax_area, state, free_until) include (account_id, zone_id, live_intents);

create table trip.travel_private (                            -- never exposed to other users
  session_id   uuid primary key references trip.sessions(id) on delete cascade,
  airline_iata char(2), flight_number text, service_date date,
  dest_iata    char(3),
  departs_at   timestamptz, boarding_at timestamptz,
  source       text not null check (source in ('scan','manual')),
  same_flight_token bytea,                                    -- HMAC(flight|date|origin), server key
  purge_after  timestamptz not null                           -- deleted by job after trip
);
create index on trip.travel_private (same_flight_token) where same_flight_token is not null;

create table trip.planned_departures (                        -- optional, aggregate forecasts only
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references core.accounts(id) on delete cascade,
  terminal_id uuid not null references geo.terminals(id),
  window_start timestamptz not null, intents core.intent[] not null,
  created_at timestamptz not null default now()
);

-- ================================================================ SOCIAL
create table social.blocks (
  blocker_id uuid not null references core.accounts(id) on delete cascade,
  blocked_id uuid not null references core.accounts(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id), check (blocker_id <> blocked_id)
);
create index on social.blocks (blocked_id, blocker_id);

create table social.swipes (                                  -- passes + seen, per trip, for dedupe
  session_id uuid not null references trip.sessions(id) on delete cascade,
  target_profile_id uuid not null references core.profiles(id) on delete cascade,
  action text not null check (action in ('pass','like')),
  created_at timestamptz not null default now(),
  primary key (session_id, target_profile_id)
);

create table social.likes (
  id            uuid primary key default gen_random_uuid(),
  from_profile  uuid not null references core.profiles(id) on delete cascade,
  to_profile    uuid not null references core.profiles(id) on delete cascade,
  intent        core.intent not null,
  kind          social.like_kind not null,
  target_item_id uuid,                                        -- media or prompt id
  target_item_version int,
  note          text check (char_length(note) <= 200),
  purpose       text,                                         -- networking: advice|hiring|partnership|chat
  state         social.like_state not null default 'pending',
  from_session  uuid references trip.sessions(id) on delete set null,
  expires_at    timestamptz not null,
  idempotency_key uuid not null,
  created_at    timestamptz not null default now(),
  unique (from_profile, to_profile, intent),
  unique (from_profile, idempotency_key),
  check (from_profile <> to_profile)
);
create index likes_inbox on social.likes (to_profile, state, created_at desc);

create table social.matches (
  id          uuid primary key default gen_random_uuid(),
  account_lo  uuid not null references core.accounts(id) on delete cascade,
  account_hi  uuid not null references core.accounts(id) on delete cascade,
  intent      core.intent not null,
  state       social.match_state not null default 'active',
  airport_id  uuid references geo.airports(id),
  context     jsonb,                          -- {liked_item, opener} for chat header
  last_seq    bigint not null default 0,      -- per-chat message sequence
  last_message_at timestamptz,
  created_at  timestamptz not null default now(),
  ended_at    timestamptz,
  check (account_lo < account_hi),
  unique (account_lo, account_hi, intent)
);
create index on social.matches (account_lo, state);
create index on social.matches (account_hi, state);

create table social.match_reads (                             -- per member read cursor
  match_id uuid references social.matches(id) on delete cascade,
  account_id uuid references core.accounts(id) on delete cascade,
  last_read_seq bigint not null default 0, archived boolean not null default false,
  primary key (match_id, account_id)
);

create table social.messages (
  match_id   uuid not null references social.matches(id) on delete cascade,
  seq        bigint not null,
  sender_id  uuid not null references core.accounts(id) on delete cascade,
  client_id  uuid not null,
  kind       text not null default 'text' check (kind in ('text','zone_card','meetup_card','contact_card','system')),
  body       text check (char_length(body) <= 2000),
  payload    jsonb,
  flagged    boolean not null default false,
  created_at timestamptz not null default now(),
  deleted_at timestamptz,
  primary key (match_id, seq),
  unique (match_id, sender_id, client_id)
);  -- at scale: partition by hash(match_id) or move to a wide-column store

create table social.meetups (
  id          uuid primary key default gen_random_uuid(),
  match_id    uuid not null references social.matches(id) on delete cascade,
  venue_id    uuid not null references geo.venues(id),
  starts_at   timestamptz not null,
  ends_by     timestamptz not null,
  version     int not null default 1,
  proposed_by uuid not null references core.accounts(id) on delete cascade,
  accepted_by uuid references core.accounts(id) on delete cascade,
  state       social.meetup_state not null default 'proposed',
  share_token text unique,                                    -- trusted-contact link
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create unique index one_open_meetup on social.meetups (match_id) where state in ('proposed','confirmed');

create table social.meetup_checkins (
  meetup_id uuid references social.meetups(id) on delete cascade,
  account_id uuid references core.accounts(id) on delete cascade,
  outcome text not null check (outcome in ('great','fine','unsafe')),
  rating smallint check (rating between 1 and 5), note text,
  created_at timestamptz not null default now(),
  primary key (meetup_id, account_id)
);

create table social.contact_exchanges (                       -- mutual opt-in "swap numbers/cards"
  match_id uuid references social.matches(id) on delete cascade,
  account_id uuid references core.accounts(id) on delete cascade,
  share jsonb not null,                                       -- {"phone":true,"email":false,"linkedin":"…"}
  created_at timestamptz not null default now(),
  primary key (match_id, account_id)
);

-- ================================================================ SAFETY
create table safety.verifications (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references core.accounts(id) on delete cascade,
  kind text not null check (kind in ('selfie_liveness','work_email','phone','id_document')),
  vendor text, vendor_ref text,                               -- no images stored
  result text not null check (result in ('pass','fail','review')),
  age_estimate_low smallint, detail jsonb,
  created_at timestamptz not null default now()
);

create table safety.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references core.accounts(id) on delete set null,
  reported_id uuid references core.accounts(id) on delete set null,   -- evidence outlives a deleted account
  subject_ref uuid not null,         -- the account id as a plain value, kept for the retention period
  match_id uuid references social.matches(id) on delete set null,
  reason safety.report_reason not null,
  details text check (char_length(details) <= 1000),
  evidence jsonb,                    -- snapshot: message seqs + profile version, copied at report time
  priority smallint not null,        -- 0 = urgent
  case_id uuid,
  retain_until timestamptz not null default now() + interval '180 days', -- IT Rules 3(1)(g); longer on a lawful order
  created_at timestamptz not null default now()
);

create table safety.cases (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid references core.accounts(id) on delete set null,
  subject_ref uuid not null,
  state safety.case_state not null default 'open',
  priority smallint not null, assignee uuid,
  sla_due_at timestamptz not null,
  created_at timestamptz not null default now(), closed_at timestamptz
);
alter table safety.reports add foreign key (case_id) references safety.cases(id);
create index on safety.cases (state, priority, sla_due_at);

create table safety.actions (
  id bigserial primary key,
  case_id uuid references safety.cases(id), subject_id uuid references core.accounts(id) on delete set null,
  subject_ref uuid not null,
  kind safety.action_kind not null, until timestamptz, reason text not null,
  actor_staff_id uuid not null, created_at timestamptz not null default now()
);

create table safety.ban_list (                                -- survives account deletion; no face data is ever kept
  id bigserial primary key,
  phone_hash bytea, device_hash bytea, oauth_sub_hash bytea,
  reason text not null, created_at timestamptz not null default now()
);
create index on safety.ban_list (phone_hash); create index on safety.ban_list (device_hash);

-- Registration details kept for 180 days after an account closes (IT Rules 3(1)(h)).
-- Encrypted by the server with a Vault key; readable only for a lawful request, each read audited.
create table safety.registration_archive (
  account_ref uuid primary key,                               -- no foreign key: the account is gone
  details_enc bytea not null,                                 -- name, phone, email, birth date, sign-up record
  closed_at timestamptz not null default now(),
  retain_until timestamptz not null default now() + interval '180 days',
  legal_hold boolean not null default false
);
create index on safety.registration_archive (retain_until) where not legal_hold;

-- Content removed for breaking the rules, preserved as evidence for 180 days (IT Rules 3(1)(g)).
create table safety.removed_content (
  id uuid primary key default gen_random_uuid(),
  subject_ref uuid not null, case_id uuid references safety.cases(id) on delete set null,
  kind text not null check (kind in ('photo','prompt','message','profile_text')),
  evidence_key text, snapshot jsonb,                          -- restricted bucket key or text copy
  removed_at timestamptz not null default now(),
  retain_until timestamptz not null default now() + interval '180 days',
  legal_hold boolean not null default false
);

-- Formal complaints to the Grievance Officer. Anyone can write in, with or without an account.
create table safety.grievances (
  id uuid primary key default gen_random_uuid(),
  account_id uuid references core.accounts(id) on delete set null,
  contact text not null, details text not null,
  kind text not null check (kind in ('intimate_or_impersonation','unlawful_content','other')),
  received_at timestamptz not null default now(),
  acknowledge_by timestamptz not null default now() + interval '24 hours',
  act_by timestamptz not null,                                -- set by the trigger below
  acknowledged_at timestamptz, resolved_at timestamptz, outcome text
);
create index on safety.grievances (act_by) where resolved_at is null;
create or replace function safety.set_grievance_deadline() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.act_by := new.received_at + case new.kind when 'intimate_or_impersonation' then interval '2 hours'
                                                when 'unlawful_content' then interval '36 hours' else interval '7 days' end;
  return new;
end $$;
create trigger grievance_deadline before insert or update of kind, received_at on safety.grievances
  for each row execute function safety.set_grievance_deadline();

-- ================================================================ PARTNER
create table partner.partners (
  id uuid primary key default gen_random_uuid(),
  legal_name text not null, brand_name text not null,
  kind text not null check (kind in ('venue','concessionaire','travel','airport_operator')),
  gstin text, pan text, fssai text, billing_email citext not null,
  kyc_state text not null default 'pending' check (kyc_state in ('pending','verified','rejected')),
  contract_ref text, rate_card jsonb not null default '{}',   -- {"per_redemption_inr":20,"percent_of_bill":0}
  state text not null default 'active',
  created_at timestamptz not null default now()
);
alter table geo.venues add foreign key (partner_id) references partner.partners(id);

create table partner.partner_users (
  partner_id uuid references partner.partners(id) on delete cascade,
  user_id uuid references auth.users(id) on delete cascade,   -- separate auth realm/app metadata
  role text not null check (role in ('owner','manager','cashier')),
  venue_ids uuid[],                                           -- cashier limited to outlets
  primary key (partner_id, user_id)
);

create table partner.offers (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references partner.partners(id),
  scope partner.offer_scope not null,
  title text not null check (char_length(title) <= 60),       -- '2 filter coffees for ₹199'
  terms text not null,
  value_type partner.value_type not null,
  value numeric(10,2), min_spend numeric(10,2), max_discount numeric(10,2),
  currency char(3) not null default 'INR',
  intents core.intent[] not null default '{dating,networking}',
  valid tstzrange not null,
  hours jsonb,                                                -- optional day/time windows
  per_user_limit smallint not null default 1,
  total_cap int, daily_cap int,
  funded_by text not null default 'partner' check (funded_by in ('partner','hopover')),
  fee jsonb not null,                                         -- {"type":"flat","inr":20} | {"type":"percent","pct":5}
  is_featured boolean not null default false,
  state partner.offer_state not null default 'draft',
  version int not null default 1,
  reviewed_by uuid, created_at timestamptz not null default now()
);
create table partner.offer_venues (
  offer_id uuid references partner.offers(id) on delete cascade,
  venue_id uuid references geo.venues(id),
  primary key (offer_id, venue_id)
);

create table partner.vouchers (
  id uuid primary key default gen_random_uuid(),
  offer_id uuid not null references partner.offers(id),
  offer_version int not null,
  venue_id uuid references geo.venues(id),
  meetup_id uuid references social.meetups(id) on delete set null,
  holder_ids uuid[] not null,                                 -- 1 (traveller) or 2 (pair)
  code text not null unique,                                  -- 6-char fallback, unambiguous alphabet
  secret bytea not null,                                      -- seeds rotating QR (HMAC-time), never sent to partners
  state partner.voucher_state not null default 'issued',
  redeemable tstzrange not null,
  created_at timestamptz not null default now()
);
create index on partner.vouchers (venue_id, state);

create table partner.redemptions (
  id uuid primary key default gen_random_uuid(),
  voucher_id uuid not null unique references partner.vouchers(id),   -- one redemption per voucher
  venue_id uuid not null references geo.venues(id),
  staff_user_id uuid references auth.users(id),
  method text not null check (method in ('qr','code','staff_pin','pos')),
  bill_amount numeric(10,2), discount_amount numeric(10,2),
  fee_amount numeric(10,2) not null, currency char(3) not null default 'INR',
  voided_at timestamptz, void_reason text,
  offline_synced boolean not null default false,
  created_at timestamptz not null default now()
);

-- ================================================================ FINANCE
create table finance.ledger (                                 -- append-only, double-entry style
  id bigserial primary key,
  partner_id uuid not null references partner.partners(id),
  source text not null,                                       -- 'redemption','void','referral','adjustment'
  source_id uuid not null,
  amount numeric(12,2) not null, currency char(3) not null,
  invoice_id uuid,
  created_at timestamptz not null default now(),
  unique (source, source_id)
);
create table finance.invoices (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references partner.partners(id),
  period daterange not null, number text unique,
  subtotal numeric(12,2) not null, gst numeric(12,2) not null, total numeric(12,2) not null,
  state text not null default 'draft' check (state in ('draft','issued','paid','disputed','void')),
  issued_at timestamptz, due_at timestamptz
);
create table finance.referral_clicks (
  id uuid primary key default gen_random_uuid(),               -- opaque click id sent to partner
  partner_id uuid not null references partner.partners(id),
  offer_id uuid references partner.offers(id),
  account_id uuid references core.accounts(id) on delete set null,
  created_at timestamptz not null default now()
);
create table finance.referral_conversions (
  id uuid primary key default gen_random_uuid(),
  click_id uuid not null references finance.referral_clicks(id),
  partner_event_id text not null,
  state text not null check (state in ('booked','confirmed','cancelled','adjusted','paid')),
  commission numeric(12,2), currency char(3),
  raw jsonb, received_at timestamptz not null default now(),
  unique (click_id, partner_event_id, state)
);

-- ================================================================ OPS
create table ops.staff (
  user_id uuid primary key references auth.users(id),
  roles ops.staff_role[] not null, airports uuid[],           -- optional scoping
  mfa_required boolean not null default true, active boolean not null default true
);
create table ops.audit_events (
  id bigserial primary key,
  actor text not null,                                        -- 'staff:<id>','system:<job>','partner:<id>'
  action text not null, target text not null, reason text,
  correlation_id uuid, payload jsonb,                         -- redacted
  created_at timestamptz not null default now()
);
create table ops.outbox (                                     -- transactional outbox → queue workers
  id bigserial primary key,
  topic text not null,                                        -- 'push.match','push.message','email.export',...
  dedupe_key text unique,
  payload jsonb not null,
  available_at timestamptz not null default now(),
  attempts int not null default 0, last_error text,
  done_at timestamptz
);
create index outbox_ready on ops.outbox (available_at) where done_at is null;
create table ops.notifications (                              -- in-app inbox
  id bigserial primary key,
  account_id uuid not null references core.accounts(id) on delete cascade,
  kind text not null, title text not null, body text, data jsonb,
  read_at timestamptz, expires_at timestamptz,
  created_at timestamptz not null default now()
);
create index on ops.notifications (account_id, created_at desc);
create table ops.feature_flags (key text primary key, value jsonb not null, updated_at timestamptz not null default now());
create table ops.data_requests (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references core.accounts(id) on delete cascade,
  kind text not null check (kind in ('export','delete')),
  state text not null default 'requested' check (state in ('requested','preparing','ready','sent','done','cancelled')),
  artefact_key text, expires_at timestamptz, created_at timestamptz not null default now()
);

-- ================================================================ lock everything down
do $$ declare s text; begin
  foreach s in array array['core','geo','trip','social','safety','partner','finance','ops'] loop
    execute format('revoke all on schema %I from public, anon, authenticated', s);
    execute format('alter default privileges in schema %I revoke all on tables from public, anon, authenticated', s);
  end loop;
end $$;
grant usage on schema api to authenticated;
