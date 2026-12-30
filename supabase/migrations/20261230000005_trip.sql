-- Hopover · trip lifecycle (HOP-042 flight by hand, HOP-045 hide me, HOP-047 expiry)
--
-- * api.save_flight: the traveller's own flight, kept only in trip.travel_private (never shown to
--   others). There is no schedule look-up yet (spike HOP-007), so the departure time is typed in and
--   boarding is estimated at 30 minutes before. Free time is cut back so it ends by boarding.
-- * api.set_hidden: hide or show the live trip. Discovery already lists only 'active' sessions, so
--   hiding takes effect on the next deck load.
-- * trip.expire_sessions: run every minute by pg_cron. Ends trips whose free time or 6-hour cap has
--   passed and expires the likes sent from them. Private travel data is purged once purge_after passes.

-- ---------------------------------------------------------------- helpers (private)
-- The caller's live trip, hidden or not. (trip.live_session is the stricter one used by discovery.)
create or replace function trip.current_session(uid uuid) returns trip.sessions
language sql stable set search_path = '' as $$
  select s.* from trip.sessions s
  where s.account_id = uid and s.state in ('active', 'hidden')
    and s.free_until > now() and s.hard_expires_at > now();
$$;

-- ---------------------------------------------------------------- flight (HOP-042)
create or replace function api.save_flight(p_airline text, p_number text, p_date date, p_departs_at timestamptz)
returns timestamptz                                            -- the estimated boarding time
language plpgsql security definer set search_path = '' as $$
declare uid uuid := core.require_active(); s trip.sessions; local_today date; board timestamptz; airline text; num text;
begin
  s := trip.current_session(uid);
  if s.id is null then raise exception 'no_live_session'; end if;
  airline := upper(trim(p_airline));
  num := upper(regexp_replace(coalesce(p_number, ''), '\s', '', 'g'));
  if airline !~ '^[A-Z0-9]{2}$' then raise exception 'bad_airline'; end if;
  if num ~ ('^' || airline) then num := substr(num, 3); end if; -- "6E 2417" typed in full
  if num !~ '^[0-9]{1,4}[A-Z]?$' then raise exception 'bad_flight_number'; end if;
  select (now() at time zone a.tz)::date into local_today from geo.airports a where a.id = s.airport_id;
  if p_date < local_today or p_date > local_today + 30 then raise exception 'bad_flight_date'; end if;
  if p_departs_at <= now() + interval '15 minutes' or p_departs_at > now() + interval '30 days' then
    raise exception 'bad_departure'; end if;
  board := p_departs_at - interval '30 minutes';

  insert into trip.travel_private (session_id, airline_iata, flight_number, service_date, departs_at, boarding_at, source, purge_after)
  values (s.id, airline, num, p_date, p_departs_at, board, 'manual', p_departs_at + interval '1 day')
  on conflict (session_id) do update set airline_iata = excluded.airline_iata, flight_number = excluded.flight_number,
    service_date = excluded.service_date, departs_at = excluded.departs_at, boarding_at = excluded.boarding_at,
    source = excluded.source, purge_after = excluded.purge_after;

  -- Free time ends by boarding (but check_in's 10-minute minimum still applies).
  if board < s.free_until and board > now() + interval '10 minutes' then
    update trip.sessions set free_until = board where id = s.id;
  end if;
  return board;
end $$;

-- ---------------------------------------------------------------- hide me (HOP-045)
create or replace function api.set_hidden(p_hidden boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := core.require_active(); s trip.sessions;
begin
  s := trip.current_session(uid);
  if s.id is null then raise exception 'no_live_session'; end if;
  if p_hidden and s.state = 'active' then
    update trip.sessions set state = 'hidden', hidden_at = now() where id = s.id;
  elsif not p_hidden and s.state = 'hidden' then
    update trip.sessions set state = 'active', hidden_at = null where id = s.id;
  end if;
  insert into ops.audit_events (actor, action, target)
  values ('user:' || uid, case when p_hidden then 'trip_hidden' else 'trip_shown' end, 'session:' || s.id);
end $$;

-- ---------------------------------------------------------------- my session, now with hidden trips
-- Only the owner sees this: boarding time comes from their own private travel data.
drop function if exists api.my_session();
create function api.my_session()
returns table (airport_iata text, terminal_code text, terminal_name text, zone_code text, zone_label text,
               free_until timestamptz, live_intents core.intent[], is_test boolean,
               hidden boolean, hidden_at timestamptz, started_at timestamptz,
               flight text, boarding_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select a.iata::text, t.code, t.name, z.code, z.label, s.free_until, s.live_intents, a.is_test,
         s.state = 'hidden', s.hidden_at, s.created_at,
         case when tp.flight_number is not null then tp.airline_iata || ' ' || tp.flight_number end, tp.boarding_at
  from trip.sessions s
  join geo.terminals t on t.id = s.terminal_id
  join geo.airports a on a.id = s.airport_id
  join geo.zones z on z.id = s.zone_id
  left join trip.travel_private tp on tp.session_id = s.id
  where s.account_id = auth.uid() and s.state in ('active', 'hidden')
    and s.free_until > now() and s.hard_expires_at > now();
$$;

-- ---------------------------------------------------------------- expiry (HOP-047)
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
  delete from trip.travel_private where purge_after <= now();
  return n;
end $$;

revoke all on function trip.current_session(uuid), trip.expire_sessions() from public, anon, authenticated;
revoke all on function api.save_flight(text, text, date, timestamptz), api.set_hidden(boolean), api.my_session() from public, anon;
grant execute on function api.save_flight(text, text, date, timestamptz), api.set_hidden(boolean), api.my_session() to authenticated;

-- Every minute. Guarded: pg_cron needs to be preloaded, which a plain Postgres image may not do.
do $$ begin
  begin
    create extension if not exists pg_cron with schema pg_catalog;
  exception when others then raise notice 'pg_cron not available (%), expiry job not scheduled', sqlerrm; return;
  end;
  perform cron.schedule('hopover-expire-trips', '* * * * *', 'select trip.expire_sessions()');
end $$;
