-- Plan 13, PR #16: the notifications inbox (HOP-101). The outbox already records every like, match,
-- message and meetup card; a trigger turns those into inbox items for the people they're for, by the
-- kinds each person left on in Settings. A one-minute job adds "time ending" and "meetup soon".
-- The same rows become push notifications once the Android build exists.

-- One item per chat (messages), per match, per meetup and per trip: `ref` names it, so a new event
-- updates the item and moves it to the top instead of adding another.
alter table ops.notifications add column ref text;
create unique index notifications_ref on ops.notifications (account_id, kind, ref) where ref is not null;
create index notifications_expiry on ops.notifications (expires_at);

-- Whether someone wants this kind (Settings › Notifications); only active accounts get items.
create or replace function ops.wants(uid uuid, kind text) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from core.accounts a where a.id = uid and a.state = 'active')
     and coalesce((select (s.notify->>kind)::boolean from core.settings s where s.account_id = uid), true);
$$;

create or replace function ops.name_in(m social.matches, uid uuid) returns text
language sql stable set search_path = '' as $$
  select p.first_name from core.profiles p where p.account_id = uid and p.intent = m.intent;
$$;

-- Read: marked read, or (for chat items) the chat is read past it.
create or replace function ops.item_read(x ops.notifications) returns boolean
language sql stable set search_path = '' as $$
  select x.read_at is not null or (x.data ? 'seq' and (x.data->>'seq')::bigint <= coalesce(
    (select r.last_read_seq from social.match_reads r where r.match_id = (x.data->>'match_id')::uuid and r.account_id = x.account_id), 0));
$$;

-- Adds an item, or refreshes the one with the same ref.
create or replace function ops.notify(uid uuid, p_kind text, p_ref text, p_title text, p_body text, p_data jsonb,
                                      p_expires timestamptz default now() + interval '7 days') returns void
language sql volatile set search_path = '' as $$
  insert into ops.notifications (account_id, kind, ref, title, body, data, expires_at)
  values (uid, p_kind, p_ref, p_title, p_body, p_data, p_expires)
  on conflict (account_id, kind, ref) where ref is not null do update
    set title = excluded.title, body = excluded.body, data = excluded.data, expires_at = excluded.expires_at,
        read_at = null, created_at = now();
$$;

-- ---------------------------------------------------------------- matching again on a later trip
-- send_like as in migration 0012, but the match event's dedupe key names the trip as well: the same
-- two people matching again on another trip reuse the match row, and the old key made that fail.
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
  if not fp.is_visible then raise exception 'profile_hidden'; end if;   -- nobody could see the like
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
          expires_at = excluded.expires_at, idempotency_key = excluded.idempotency_key,
          -- a like re-used on a later trip belongs to that trip (else the expiry job ends it again at once)
          kind = excluded.kind, target_item_id = excluded.target_item_id, target_item_version = excluded.target_item_version,
          purpose = excluded.purpose, from_session = excluded.from_session, created_at = now()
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
    values ('push.match', 'match:'||mid||':'||me.id, jsonb_build_object('match_id', mid, 'to', array[uid, tp.account_id]));
  else
    insert into ops.outbox (topic, dedupe_key, payload)
    values ('push.like', 'like:'||lid||':'||p_idem, jsonb_build_object('to', tp.account_id, 'intent', tp.intent));
  end if;
  return query select lid, mid;
end $$;

-- ---------------------------------------------------------------- outbox → inbox
create or replace function ops.outbox_to_inbox() returns trigger
language plpgsql set search_path = '' as $$
declare m social.matches; msg social.messages; who uuid; other uuid; n int;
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
  end if;
  return null;
end $$;
create trigger outbox_to_inbox after insert on ops.outbox for each row execute function ops.outbox_to_inbox();

-- The app's badge listens on "user:<id>"; a new or refreshed item tells it to count again. Items
-- from a chat message skip it: the message's own "msg" hint already makes the app count.
create or replace function ops.inbox_hint() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.data ? 'seq' then return null; end if;
  perform social.nudge('user:' || new.account_id, 'inbox', '{}'::jsonb);
  return null;
end $$;
create trigger inbox_hint after insert or update of created_at on ops.notifications for each row execute function ops.inbox_hint();

-- ---------------------------------------------------------------- timers (every minute)
create or replace function ops.inbox_timers() returns void
language sql volatile set search_path = '' as $$
  -- Free time ends within 15 minutes: one item per trip, gone when the trip is.
  insert into ops.notifications (account_id, kind, ref, title, body, data, expires_at)
  select s.account_id, 'time', s.id::text, 'Your free time ends soon', 'Extend it on your trip pass if your plans changed.',
         jsonb_build_object('session_id', s.id), s.free_until
    from trip.sessions s
   where s.state in ('active', 'hidden') and s.free_until > now() and s.free_until <= now() + interval '15 minutes'
     and ops.wants(s.account_id, 'time')
  on conflict (account_id, kind, ref) where ref is not null do nothing;

  -- A confirmed meetup starts within 10 minutes: both people.
  insert into ops.notifications (account_id, kind, ref, title, body, data, expires_at)
  select who, 'meetup', mu.id || ':soon', 'Your meetup at ' || ve.name || ' starts soon', 'Head over in the next few minutes.',
         jsonb_build_object('match_id', m.id, 'meetup_id', mu.id), mu.starts_at + interval '1 hour'
    from social.meetups mu join geo.venues ve on ve.id = mu.venue_id join social.matches m on m.id = mu.match_id
    cross join unnest(array[m.account_lo, m.account_hi]) who
   where mu.state = 'confirmed' and mu.starts_at > now() and mu.starts_at <= now() + interval '10 minutes'
     and ops.wants(who, 'meetups')
  on conflict (account_id, kind, ref) where ref is not null do nothing;

  delete from ops.notifications where expires_at < now();
$$;

do $$ begin
  begin
    create extension if not exists pg_cron with schema pg_catalog;
  exception when others then raise notice 'pg_cron not available (%), inbox timers not scheduled', sqlerrm; return;
  end;
  perform cron.schedule('hopover-inbox-timers', '* * * * *', 'select ops.inbox_timers()');
end $$;

-- ---------------------------------------------------------------- what the app reads
-- Your items that still count: not expired, a chat item only while the chat is open to you, a time
-- item only for the trip you're on. A chat item reads as read once you've read the chat itself.
create or replace function ops.inbox_rows(uid uuid)
returns table (id bigint, kind text, title text, body text, data jsonb, is_read boolean, created_at timestamptz)
language sql stable set search_path = '' as $$
  select x.id, x.kind, x.title, x.body, x.data, ops.item_read(x), x.created_at
  from ops.notifications x
  left join social.matches m on m.id = (x.data->>'match_id')::uuid
  where x.account_id = uid and (x.expires_at is null or x.expires_at > now())
    and (m.id is null or (m.state not in ('blocked', 'unmatched') and not social.is_blocked(m.account_lo, m.account_hi)))
    and (x.kind <> 'time' or (x.data->>'session_id')::uuid = (trip.current_session(uid)).id);
$$;

create or replace function api.inbox()
returns table (id bigint, kind text, title text, body text, data jsonb, is_read boolean, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select * from ops.inbox_rows(core.require_active()) order by created_at desc, id desc limit 60;
$$;

create or replace function api.inbox_read(p_ids bigint[]) returns void
language sql volatile security definer set search_path = '' as $$
  update ops.notifications set read_at = now() where account_id = core.require_active() and id = any(p_ids) and read_at is null;
$$;

create or replace function api.inbox_read_all() returns void
language sql volatile security definer set search_path = '' as $$
  update ops.notifications set read_at = now() where account_id = core.require_active() and read_at is null;
$$;

-- Opening a chat reads everything the inbox holds for it (its match, messages and meetup items).
create or replace function api.inbox_read_chat(p_match uuid) returns void
language sql volatile security definer set search_path = '' as $$
  update ops.notifications set read_at = now()
   where account_id = core.require_active() and data->>'match_id' = p_match::text and read_at is null;
$$;

-- badges: + inbox, and new matches you haven't opened (the Chats dot) (otherwise as in migration 0009)
create or replace function api.badges() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := core.require_active(); inbox int; new_matches int;
begin
  select count(*) filter (where not is_read), count(*) filter (where kind = 'match' and not is_read)
    into inbox, new_matches from ops.inbox_rows(uid);
  return jsonb_build_object(
    'unread', (select coalesce(sum(greatest(m.last_seq - coalesce(r.last_read_seq, 0), 0)), 0)::int
               from social.matches m
               left join social.match_reads r on r.match_id = m.id and r.account_id = uid
               join core.accounts a on a.id = social.other_member(m, uid) and a.state = 'active'
               where uid in (m.account_lo, m.account_hi) and m.state not in ('blocked', 'unmatched')
                 and not social.is_blocked(m.account_lo, m.account_hi) and not coalesce(r.archived, false)),
    'likes', (select count(*)::int from unnest(enum_range(null::core.intent)) i, lateral social.likes_list(uid, i, false)),
    'inbox', inbox, 'new_matches', new_matches);
end $$;

revoke all on function ops.wants(uuid, text), ops.name_in(social.matches, uuid),
  ops.notify(uuid, text, text, text, text, jsonb, timestamptz), ops.item_read(ops.notifications), ops.outbox_to_inbox(), ops.inbox_hint(),
  ops.inbox_timers(), ops.inbox_rows(uuid) from public, anon, authenticated;
revoke all on function api.inbox(), api.inbox_read(bigint[]), api.inbox_read_all(), api.inbox_read_chat(uuid) from public, anon;
grant execute on function api.inbox(), api.inbox_read(bigint[]), api.inbox_read_all(), api.inbox_read_chat(uuid) to authenticated;
