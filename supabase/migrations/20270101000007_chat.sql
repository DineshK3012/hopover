-- Hopover · chat and likes inbox (HOP-070 messages, HOP-071 chats list, HOP-062 likes inbox, part of HOP-063)
--
-- Plan: docs/plans/05-chat-and-likes.md. The database is the source of truth; Realtime only carries
-- hints ({seq}) and the app fetches the messages itself (ADR-003, docs/05 §3).
--
-- * A chat is open while the match is active, nobody blocked, and both people still have a trip
--   (live or hidden). "You can chat until one of you boards." Earlier chats stay readable.
-- * Matched people may see each other's profile and photos after the deck no longer shows them.
-- * api.thread replaces api.messages_since: it says "mine" instead of returning the other person's
--   account id.
-- * Dating like notes stay hidden in the inbox until you match (HOP-062); networking notes show.

-- ---------------------------------------------------------------- when a match (re)opened
-- api.send_like re-activates an old match row when the same two people match again on a later trip,
-- so "this trip" is measured from when the match last opened, not when the row was first made.
alter table social.matches add column opened_at timestamptz not null default now();
update social.matches set opened_at = created_at;
create or replace function social.match_reopened() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.state = 'active' and (old.state <> 'active' or old.ended_at is not null) then new.opened_at := now(); end if;
  return new;
end $$;
create trigger match_reopened before update of state, ended_at on social.matches
  for each row execute function social.match_reopened();

-- ---------------------------------------------------------------- helpers (private)
create or replace function social.other_member(m social.matches, uid uuid) returns uuid
language sql immutable set search_path = '' as $$
  select case when uid = m.account_lo then m.account_hi else m.account_lo end;
$$;

create or replace function social.chat_open(m social.matches) returns boolean
language sql stable set search_path = '' as $$
  select m.state = 'active' and not social.is_blocked(m.account_lo, m.account_hi)
     and (trip.current_session(m.account_lo)).id is not null
     and (trip.current_session(m.account_hi)).id is not null;
$$;

-- The match between two people for an intent that is still active and not blocked.
create or replace function social.active_match(a uuid, b uuid, i core.intent) returns social.matches
language sql stable set search_path = '' as $$
  select m.* from social.matches m
  where m.account_lo = least(a, b) and m.account_hi = greatest(a, b) and m.intent = i
    and m.state = 'active' and not social.is_blocked(a, b);
$$;

-- Loads a match the caller belongs to, or fails the same way for "no such match" and "not yours".
create or replace function social.my_match(p_match uuid, uid uuid) returns social.matches
language plpgsql stable set search_path = '' as $$
declare m social.matches;
begin
  select * into m from social.matches where id = p_match;
  if m.id is null or uid not in (m.account_lo, m.account_hi) then raise exception 'not_a_member'; end if;
  if m.state = 'blocked' or social.is_blocked(m.account_lo, m.account_hi) then raise exception 'chat_closed'; end if;
  return m;
end $$;

-- First photo of a profile that may be shown at an airport.
create or replace function core.main_photo(pid uuid, airport uuid) returns text
language sql stable set search_path = '' as $$
  select m.storage_key from core.profile_media m
  where m.profile_id = pid and core.media_is_shown(m.state, airport) order by m.position limit 1;
$$;

-- Plain words for what a like pointed at, for the inbox and the chat header. If that photo or prompt
-- has since been removed, it reads as a like of the whole profile.
create or replace function social.like_item(l social.likes) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(case l.kind
    when 'prompt' then (select jsonb_build_object('kind', 'prompt', 'label', pc.text, 'answer', pp.answer)
                          from core.profile_prompts pp join core.prompt_catalogue pc on pc.id = pp.prompt_id
                          where pp.id = l.target_item_id)
    when 'photo' then (select jsonb_build_object('kind', 'photo', 'key', m.storage_key)
                         from core.profile_media m where m.id = l.target_item_id)
    end, jsonb_build_object('kind', 'profile'));
$$;

-- Wider than the deck rule: you may also see the person you're matched with.
create or replace function social.can_see_profile(viewer uuid, pid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select social.can_view_profile(viewer, pid) or exists (
    select 1 from core.profiles p
    where p.id = pid and (social.active_match(viewer, p.account_id, p.intent)).id is not null);
$$;

create or replace function social.can_view_photo(key text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from core.profile_media m
    join core.profiles p on p.id = m.profile_id
    where m.storage_key = key and m.state in ('approved', 'pending_review')
      and (
        -- in the deck now: shown by the rules of the airport they're at
        exists (select 1 from trip.sessions s where s.account_id = p.account_id and s.state = 'active'
                  and core.media_is_shown(m.state, s.airport_id) and social.can_view_profile(auth.uid(), m.profile_id))
        -- matched: shown by the rules of the airport you matched at
        or exists (select 1 from social.matches x
                     where x.id = (social.active_match(auth.uid(), p.account_id, p.intent)).id
                       and core.media_is_shown(m.state, x.airport_id))));
$$;

-- Realtime topics: "match:<id>" for its two members, "user:<id>" for that person.
create or replace function social.may_join(topic text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid(); mid uuid;
begin
  if uid is null or topic is null then return false; end if;
  if topic = 'user:' || uid then return true; end if;
  if topic !~ '^match:[0-9a-f-]{36}$' then return false; end if;
  mid := substr(topic, 7)::uuid;
  return exists (select 1 from social.matches m where m.id = mid and uid in (m.account_lo, m.account_hi)
                   and m.state <> 'blocked' and not social.is_blocked(m.account_lo, m.account_hi));
end $$;

-- Sends a hint after commit. Skipped where Realtime isn't installed (the plain test database).
create or replace function social.nudge(topic text, event text, payload jsonb) returns void
language plpgsql volatile set search_path = '' as $$
begin
  if to_regprocedure('realtime.send(jsonb,text,text,boolean)') is null then return; end if;
  execute 'select realtime.send($1, $2, $3, true)' using payload, event, topic;
end $$;

-- ---------------------------------------------------------------- profile view for matches
create or replace function api.profile_card(p_profile uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := core.require_active(); p core.profiles; a core.accounts; s trip.sessions; z geo.zones; ap uuid;
begin
  if not social.can_see_profile(uid, p_profile) then raise exception 'not_available'; end if;
  select * into p from core.profiles where id = p_profile;
  select * into a from core.accounts where id = p.account_id;
  s := trip.current_session(p.account_id);
  select * into z from geo.zones where id = s.zone_id;
  ap := coalesce(s.airport_id, (social.active_match(uid, p.account_id, p.intent)).airport_id);
  return jsonb_build_object(
    'profile_id', p.id, 'intent', p.intent, 'first_name', p.first_name,
    'matched', (social.active_match(uid, p.account_id, p.intent)).id is not null,
    'age', case when p.intent = 'dating' then extract(year from age(a.birth_date))::int end,
    'headline', p.headline, 'home_city', p.home_city, 'verified', a.is_selfie_verified,
    'zone_code', z.code, 'zone_label', z.label, 'side', s.side,
    'free_label', case when s.id is not null then trip.free_label(s.free_until) end,
    'role_title', p.role_title, 'industry', p.industry,
    'company', case when p.show_company then p.company_name end,
    'can_help_with', p.can_help_with, 'looking_for', p.looking_for,
    'photos', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'key', m.storage_key, 'version', m.version) order by m.position)
                        from core.profile_media m where m.profile_id = p.id and core.media_is_shown(m.state, ap)), '[]'),
    'prompts', coalesce((select jsonb_agg(jsonb_build_object('id', pp.id, 'version', pp.version, 'label', pc.text, 'answer', pp.answer) order by pp.position)
                         from core.profile_prompts pp join core.prompt_catalogue pc on pc.id = pp.prompt_id where pp.profile_id = p.id), '[]'));
end $$;

-- ---------------------------------------------------------------- likes again on a later trip
-- A like that expired is re-used (one row per pair and intent). Two fixes for liking the same person
-- again: the push key includes the request's idempotency key (the old key failed on a duplicate), and
-- the re-used row takes the new like's trip, target and purpose (with the old trip, the expiry job
-- expired it again within a minute).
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
    values ('push.match', 'match:'||mid, jsonb_build_object('match_id', mid, 'to', array[uid, tp.account_id]));
  else
    insert into ops.outbox (topic, dedupe_key, payload)
    values ('push.like', 'like:'||lid||':'||p_idem, jsonb_build_object('to', tp.account_id, 'intent', tp.intent));
  end if;
  return query select lid, mid;
end $$;

-- ---------------------------------------------------------------- messages (HOP-070)
create or replace function api.send_message(p_match uuid, p_client_id uuid, p_kind text, p_body text, p_payload jsonb default null)
returns table (seq bigint, created_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare uid uuid := core.require_active(); m social.matches; other uuid; s bigint; existing social.messages;
begin
  m := social.my_match(p_match, uid);
  other := social.other_member(m, uid);
  perform social.lock_pair(uid, other);
  -- a replay of a message that already went through answers the same, even if the chat closed since
  select * into existing from social.messages x where x.match_id = p_match and x.sender_id = uid and x.client_id = p_client_id;
  if existing.seq is not null then return query select existing.seq, existing.created_at; return; end if;

  select * into m from social.matches where id = p_match for update;    -- re-read under lock
  if not social.chat_open(m) then raise exception 'chat_closed'; end if;
  if p_kind not in ('text','zone_card','meetup_card','contact_card') then raise exception 'bad_kind'; end if;
  if p_kind = 'text' and coalesce(btrim(p_body), '') = '' then raise exception 'empty_message'; end if;
  if char_length(p_body) > 2000 then raise exception 'message_too_long'; end if;

  s := m.last_seq + 1;
  insert into social.messages (match_id, seq, sender_id, client_id, kind, body, payload)
  values (p_match, s, uid, p_client_id, p_kind, btrim(p_body), p_payload);
  update social.matches set last_seq = s, last_message_at = now() where id = p_match;
  update social.match_reads set last_read_seq = s where match_id = p_match and account_id = uid;
  insert into ops.outbox (topic, dedupe_key, payload)
  values ('push.message', 'msg:'||p_match||':'||s, jsonb_build_object('match_id', p_match, 'seq', s, 'to', other));
  perform social.nudge('match:' || p_match, 'msg', jsonb_build_object('seq', s));
  perform social.nudge('user:' || other, 'msg', jsonb_build_object('match_id', p_match, 'seq', s));
  return query select s, now();
end $$;

drop function if exists api.messages_since(uuid, bigint, int);
create function api.thread(p_match uuid, p_after bigint default 0, p_limit int default 100)
returns table (seq bigint, mine boolean, kind text, body text, payload jsonb, created_at timestamptz, client_id uuid)
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := core.require_active(); m social.matches;
begin
  m := social.my_match(p_match, uid);
  return query
    select x.seq, x.sender_id = uid, x.kind, x.body, x.payload, x.created_at,
           case when x.sender_id = uid then x.client_id end
    from social.messages x
    where x.match_id = p_match and x.seq > coalesce(p_after, 0) and x.deleted_at is null
    order by x.seq limit least(greatest(p_limit, 1), 200);
end $$;

-- Moves your read cursor forward, never back, and tells the other phone (for "Seen").
create or replace function api.mark_read(p_match uuid, p_seq bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := core.require_active(); m social.matches; moved int;
begin
  m := social.my_match(p_match, uid);
  update social.match_reads set last_read_seq = least(p_seq, m.last_seq)
   where match_id = p_match and account_id = uid and last_read_seq < least(p_seq, m.last_seq);
  get diagnostics moved = row_count;
  if moved > 0 then
    perform social.nudge('match:' || p_match, 'read', jsonb_build_object('seq', least(p_seq, m.last_seq),
                         'by', case when uid = m.account_lo then 'lo' else 'hi' end));
  end if;
end $$;

-- ---------------------------------------------------------------- chats list (HOP-071)
-- Each person's trip is looked up once per row (a composite call in FROM runs once; `(f(x)).*` in
-- a select list would run it once per column). Blocked pairs are filtered out, so a chat is open when
-- the match is active and both people still have a trip.
create or replace function api.chats()
returns table (match_id uuid, intent core.intent, open boolean, this_trip boolean,
               profile_id uuid, first_name text, verified boolean, photo text,
               last_kind text, last_body text, last_mine boolean, last_at timestamptz, unread int,
               zone_code text, free_label text, airport text, matched_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := core.require_active(); mine trip.sessions;
begin
  mine := trip.current_session(uid);
  return query
  select m.id, m.intent, m.state = 'active' and mine.id is not null and ts.id is not null,
         mine.id is not null and m.opened_at >= mine.created_at,
         p.id, p.first_name, a.is_selfie_verified, core.main_photo(p.id, m.airport_id),
         lm.kind, lm.body, lm.sender_id = uid, coalesce(m.last_message_at, m.opened_at),
         greatest(m.last_seq - coalesce(r.last_read_seq, 0), 0)::int,
         z.code, case when ts.id is not null then trip.free_label(ts.free_until) end,
         ap.iata::text || coalesce(' ' || t.code, ''), m.opened_at
  from social.matches m
  join core.profiles p on p.account_id = social.other_member(m, uid) and p.intent = m.intent
  join core.accounts a on a.id = p.account_id and a.state = 'active'
  left join social.match_reads r on r.match_id = m.id and r.account_id = uid
  left join lateral (select x.kind, x.body, x.sender_id from social.messages x
                     where x.match_id = m.id and x.deleted_at is null order by x.seq desc limit 1) lm on true
  left join lateral trip.current_session(p.account_id) ts on true
  left join geo.zones z on z.id = ts.zone_id
  left join geo.airports ap on ap.id = m.airport_id
  left join lateral (select t0.code from geo.terminals t0 join trip.sessions s0 on s0.terminal_id = t0.id
                     where s0.account_id = uid and s0.created_at <= m.opened_at order by s0.created_at desc limit 1) t on true
  where uid in (m.account_lo, m.account_hi) and m.state <> 'blocked'
    and not social.is_blocked(m.account_lo, m.account_hi)
    and not coalesce(r.archived, false)
  order by 4 desc, 12 desc;
end $$;

-- What the chat screen shows above the messages: who, where, what you both liked, the read cursor.
-- `side` says which member you are ('lo' / 'hi'), so the app can tell whose "read" hint it got.
create or replace function api.chat_header(p_match uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := core.require_active(); m social.matches; other uuid; p core.profiles; ts trip.sessions; ms trip.sessions;
        z geo.zones; their_read bigint; my_read bigint;
begin
  m := social.my_match(p_match, uid);   -- raises for blocked pairs
  other := social.other_member(m, uid);
  select * into p from core.profiles where account_id = other and intent = m.intent;
  ts := trip.current_session(other);
  ms := trip.current_session(uid);
  select * into z from geo.zones where id = ts.zone_id;
  select last_read_seq into their_read from social.match_reads where match_id = m.id and account_id = other;
  select last_read_seq into my_read from social.match_reads where match_id = m.id and account_id = uid;
  return jsonb_build_object(
    'match_id', m.id, 'intent', m.intent, 'open', m.state = 'active' and ts.id is not null and ms.id is not null,
    'side', case when uid = m.account_lo then 'lo' else 'hi' end,
    'profile_id', p.id, 'first_name', p.first_name,
    'verified', (select is_selfie_verified from core.accounts where id = other),
    'photo', core.main_photo(p.id, m.airport_id),
    'zone_code', z.code, 'free_label', case when ts.id is not null then trip.free_label(ts.free_until) end,
    'together_min', case when ts.id is not null and ms.id is not null
                         then greatest((extract(epoch from least(ts.free_until, ms.free_until) - now()) / 60)::int, 0) end,
    'their_read_seq', coalesce(their_read, 0), 'my_read_seq', coalesce(my_read, 0),
    'likes', coalesce((select jsonb_agg(jsonb_build_object(
                         'mine', fp.account_id = uid, 'note', l.note, 'item', social.like_item(l))
                         order by fp.account_id = uid desc)   -- yours first, as on the kit board
                       from social.likes l join core.profiles fp on fp.id = l.from_profile
                       where l.id::text in (m.context->>'a_like', m.context->>'b_like')), '[]'),
    'prompts', coalesce((select jsonb_agg(jsonb_build_object('label', pc.text, 'answer', pp.answer) order by pp.position)
                         from core.profile_prompts pp join core.prompt_catalogue pc on pc.id = pp.prompt_id
                         where pp.profile_id = p.id), '[]'));
end $$;

-- ---------------------------------------------------------------- likes inbox (HOP-062)
-- One rule for both lists: pending, not expired, and the other person is still someone you could see
-- in the deck. Dating notes stay hidden from the person liked until you match.
create or replace function social.likes_list(viewer uuid, p_intent core.intent, p_sent boolean)
returns table (like_id uuid, profile_id uuid, first_name text, age int, verified boolean, photo text,
               item jsonb, note text, purpose text, zone_code text, expires_label text, leaving_soon boolean, created_at timestamptz)
language sql stable set search_path = '' as $$
  select l.id, op.id, op.first_name,
         case when p_intent = 'dating' then extract(year from age(a.birth_date))::int end,
         a.is_selfie_verified, core.main_photo(op.id, s.airport_id), social.like_item(l),
         case when p_sent or p_intent = 'networking' then l.note end, l.purpose, z.code,
         trip.free_label(l.expires_at), l.expires_at - now() < interval '20 minutes', l.created_at
  from core.profiles mp
  join social.likes l on l.intent = p_intent and l.state = 'pending' and l.expires_at > now()
   and mp.id = case when p_sent then l.from_profile else l.to_profile end
  join core.profiles op on op.id = case when p_sent then l.to_profile else l.from_profile end
  join core.accounts a on a.id = op.account_id
  join trip.sessions s on s.id = (trip.live_session(op.account_id)).id
  join geo.zones z on z.id = s.zone_id
  where mp.account_id = viewer and mp.intent = p_intent and social.can_view_profile(viewer, op.id)
  order by l.created_at desc;
$$;

create function api.likes_inbox(p_intent core.intent)
returns table (like_id uuid, profile_id uuid, first_name text, age int, verified boolean, photo text,
               item jsonb, note text, purpose text, zone_code text, expires_label text, leaving_soon boolean, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select * from social.likes_list(core.require_active(), p_intent, false);
$$;

create function api.likes_sent(p_intent core.intent)
returns table (like_id uuid, profile_id uuid, first_name text, age int, verified boolean, photo text,
               item jsonb, note text, purpose text, zone_code text, expires_label text, leaving_soon boolean, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select * from social.likes_list(core.require_active(), p_intent, true);
$$;

-- Tab badges: unread messages and likes waiting, counted directly.
create or replace function api.badges() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := core.require_active();
begin
  return jsonb_build_object(
    'unread', (select coalesce(sum(greatest(m.last_seq - coalesce(r.last_read_seq, 0), 0)), 0)::int
               from social.matches m
               left join social.match_reads r on r.match_id = m.id and r.account_id = uid
               join core.accounts a on a.id = social.other_member(m, uid) and a.state = 'active'
               where uid in (m.account_lo, m.account_hi) and m.state <> 'blocked'
                 and not social.is_blocked(m.account_lo, m.account_hi) and not coalesce(r.archived, false)),
    'likes', (select count(*)::int from unnest(enum_range(null::core.intent)) i, lateral social.likes_list(uid, i, false)));
end $$;

-- ---------------------------------------------------------------- Realtime authorization
do $$ begin
  if to_regclass('realtime.messages') is null then raise notice 'realtime not present, skipping policies'; return; end if;
  execute 'drop policy if exists "hopover topics: receive" on realtime.messages';
  execute $p$create policy "hopover topics: receive" on realtime.messages for select to authenticated
    using (realtime.messages.extension = 'broadcast' and social.may_join((select realtime.topic())))$p$;
end $$;

-- ---------------------------------------------------------------- grants
revoke all on function social.other_member(social.matches, uuid), social.chat_open(social.matches),
  social.active_match(uuid, uuid, core.intent), social.my_match(uuid, uuid), core.main_photo(uuid, uuid),
  social.like_item(social.likes), social.can_see_profile(uuid, uuid), social.nudge(text, text, jsonb),
  social.likes_list(uuid, core.intent, boolean)
  from public, anon, authenticated;
-- Called by the storage and Realtime policies, which run as the caller; each only answers yes or no.
revoke all on function social.can_view_photo(text), social.may_join(text) from public, anon;
grant execute on function social.can_view_photo(text), social.may_join(text) to authenticated;
revoke all on function api.profile_card(uuid), api.send_message(uuid, uuid, text, text, jsonb), api.thread(uuid, bigint, int),
  api.mark_read(uuid, bigint), api.chats(), api.chat_header(uuid), api.likes_inbox(core.intent), api.likes_sent(core.intent),
  api.badges() from public, anon;
grant execute on function api.profile_card(uuid), api.send_message(uuid, uuid, text, text, jsonb), api.thread(uuid, bigint, int),
  api.mark_read(uuid, bigint), api.chats(), api.chat_header(uuid), api.likes_inbox(core.intent), api.likes_sent(core.intent),
  api.badges() to authenticated;
