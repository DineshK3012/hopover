-- Hopover · the nearest help desk for the Emergency screen (part of HOP-093, FR-08.5).
-- Plan: docs/plans/09-safety-centre.md. Police first, then information, then medical; within each,
-- your own zone first, then the shortest walk. Only desks on your side of security and in your
-- passenger area (airside domestic and international don't mix). It also returns the airport's country
-- and emergency number, which the app keeps for when there's no network.

create or replace function api.help_desk()
returns table (kind text, landmark text, zone_code text, walk_min int, phone text, country text, emergency_number text)
language sql stable security definer set search_path = '' as $$
  select h.kind, h.landmark, z.code,
         (case when z.id = s.zone_id then 2 else coalesce(w.minutes, 10) end)::int,
         h.phone, a.country_code::text, a.emergency_number
  from trip.current_session(core.require_active()) s
  join geo.airports a on a.id = s.airport_id
  join geo.zones z on z.terminal_id = s.terminal_id and z.side = s.side and z.pax_area = s.pax_area and geo.zone_is_current(z)
  join geo.help_desks h on h.zone_id = z.id
  left join geo.walk_times w on w.from_zone = s.zone_id and w.to_zone = z.id
  where s.id is not null
  order by array_position(array['airport_police', 'info', 'medical'], h.kind) nulls last,
           z.id = s.zone_id desc,
           coalesce(w.minutes, 10)
  limit 1;
$$;

revoke all on function api.help_desk() from public, anon;
grant execute on function api.help_desk() to authenticated;
