-- Hopover · share a meetup with someone you trust (HOP-082, FR-07.5). Plan: docs/plans/08-share-meetup.md.
--
-- Each person gets their own link for a confirmed meetup, so the page can say who is sharing without
-- knowing anyone's account. The page shows first names, the place, the zone and the time; never photos,
-- phone numbers, ids or the chat. It goes quiet once the meetup is over (+30 min) or the link is stopped.

create table social.meetup_shares (
  token      text primary key,
  meetup_id  uuid not null references social.meetups(id) on delete cascade,
  account_id uuid not null references core.accounts(id) on delete cascade,
  created_at timestamptz not null default now(),
  stopped_at timestamptz,
  unique (meetup_id, account_id)
);

-- 24 random bytes as URL-safe text (no + / =).
create or replace function social.new_share_token() returns text
language sql volatile set search_path = '' as $$
  select translate(encode(extensions.gen_random_bytes(24), 'base64'), '+/=', '-_');
$$;

-- Your link for a confirmed meetup you're in: the same link while it's on; after "Stop sharing" a new one,
-- so whoever had the old link stays cut off.
create or replace function api.share_meetup(p_meetup uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare uid uuid := core.require_safety_caller(); mu social.meetups; tok text;
begin
  mu := social.member_meetup(p_meetup, uid);
  if mu.state <> 'confirmed' or mu.ends_by <= now() then raise exception 'not_shareable'; end if;
  select token into tok from social.meetup_shares where meetup_id = p_meetup and account_id = uid and stopped_at is null;
  if tok is null then      -- never shared, or stopped: a fresh link
    insert into social.meetup_shares (token, meetup_id, account_id) values (social.new_share_token(), p_meetup, uid)
    on conflict (meetup_id, account_id) do update set token = excluded.token, stopped_at = null, created_at = now()
    returning token into tok;
    insert into ops.audit_events (actor, action, target) values ('user:' || uid, 'meetup_shared', 'meetup:' || p_meetup);
  end if;
  return tok;
end $$;

-- Your link if it's on, without turning anything on (null if you haven't shared or have stopped).
create or replace function api.my_share(p_meetup uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := core.require_safety_caller();
begin
  perform social.member_meetup(p_meetup, uid);
  return (select token from social.meetup_shares where meetup_id = p_meetup and account_id = uid and stopped_at is null);
end $$;

create or replace function api.stop_sharing(p_meetup uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := core.require_safety_caller();
begin
  update social.meetup_shares set stopped_at = now() where meetup_id = p_meetup and account_id = uid and stopped_at is null;
end $$;

-- What the trusted contact's page shows. Callable without signing in, and only with the token.
-- Unknown, stopped and old links all answer the same way, so a token can't be probed.
create or replace function api.shared_meetup(p_token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select jsonb_build_object(
      'live', true,
      'state', mu.state,
      'sharer', sa.first_name,
      'other', oa.first_name,
      'place', ve.name, 'landmark', ve.landmark, 'zone', z.code,
      'terminal', te.code, 'airport', ap.iata, 'airport_name', ap.name, 'tz', ap.tz,
      'starts_at', mu.starts_at, 'ends_by', mu.ends_by,
      -- the database's clock decides, so the page needs none of its own
      'started', mu.starts_at <= now(), 'over', mu.state = 'completed' or mu.ends_by <= now())
    from social.meetup_shares sh
    join social.meetups mu on mu.id = sh.meetup_id
    join social.matches m on m.id = mu.match_id
    join core.accounts sa on sa.id = sh.account_id
    join core.accounts oa on oa.id = social.other_member(m, sh.account_id)
    join geo.venues ve on ve.id = mu.venue_id
    join geo.zones z on z.id = ve.zone_id
    join geo.terminals te on te.id = z.terminal_id
    join geo.airports ap on ap.id = te.airport_id
    where sh.token = p_token and sh.stopped_at is null and mu.ends_by + interval '30 minutes' > now()
      and mu.state in ('confirmed', 'completed', 'cancelled')),
    jsonb_build_object('live', false));
$$;

-- ---------------------------------------------------------------- meetups carry the airport's time zone
-- so the share preview and message show the same clock time as the shared page.
-- What a meetup looks like to one of its two people (null for no meetup).
create or replace function social.meetup_json(mu social.meetups, uid uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'meetup_id', mu.id, 'match_id', mu.match_id, 'state', mu.state, 'version', mu.version,
    'starts_at', mu.starts_at, 'ends_by', mu.ends_by, 'mine', mu.proposed_by = uid, 'intent', m.intent,
    'tz', (select a.tz from geo.terminals t join geo.airports a on a.id = t.airport_id where t.id = z.terminal_id),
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

-- ---------------------------------------------------------------- grants
revoke all on table social.meetup_shares from public, anon, authenticated;
revoke all on function social.new_share_token() from public, anon, authenticated;
revoke all on function api.share_meetup(uuid), api.my_share(uuid), api.stop_sharing(uuid), api.shared_meetup(text) from public, anon;
grant execute on function api.share_meetup(uuid), api.my_share(uuid), api.stop_sharing(uuid) to authenticated;
-- The signed-out web page needs the api schema, so first make sure no api function is open to it by
-- default: every api function is for signed-in people (as since migration 0002), nothing for anon or
-- PUBLIC, and new functions start closed too.
do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'api' loop
    execute format('grant execute on function %s to authenticated', f);
    execute format('revoke execute on function %s from public, anon', f);
  end loop;
end $$;
alter default privileges in schema api revoke execute on functions from public;
-- the one api function the signed-out web page may call
grant usage on schema api to anon;
grant execute on function api.shared_meetup(text) to anon;
