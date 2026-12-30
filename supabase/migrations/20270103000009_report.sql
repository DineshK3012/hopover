-- Hopover · report with evidence (HOP-091), auto-hide (HOP-095), unmatch (part of HOP-073),
-- blocked people and unblock (rest of HOP-090). Plan: docs/plans/07-report-and-safety-sheet.md.

-- ---------------------------------------------------------------- schema
-- A safety hold keeps someone out of sight (every trip hidden) until a moderator reviews it.
alter table core.accounts add column safety_hold_at timestamptz;
-- Blocks get their own id, so the app can unblock without ever holding the other person's account id.
alter table social.blocks add column id uuid not null default gen_random_uuid() unique;

-- Who may use the safety tools: anyone signed in whose account still exists (paused or held people too;
-- a report or a block must never fail because of your own account's state).
create or replace function core.require_safety_caller() returns uuid
language plpgsql stable set search_path = '' as $$
declare uid uuid := auth.uid(); st core.account_state;
begin
  if uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  select state into st from core.accounts where id = uid;
  if st is null or st in ('banned', 'deleting', 'deleted') then raise exception 'account_not_active' using errcode = '42501'; end if;
  return uid;
end $$;

-- One place for how urgent a reason is and how soon a person must look at it.
-- 0 within an hour (under 18, my photos: the law allows 2 h), 1 within four, 2 within a day.
create or replace function safety.priority(r safety.report_reason) returns smallint language sql immutable as $$
  select (case when r in ('under_18', 'images_of_me') then 0 when r in ('unsafe', 'inappropriate_messages') then 1 else 2 end)::smallint;
$$;
create or replace function safety.sla(pr smallint) returns interval language sql immutable as $$
  select case pr when 0 then interval '1 hour' when 1 then interval '4 hours' else interval '24 hours' end;
$$;
-- Within a priority, which reason a merged report keeps (unsafe over inappropriate messages, and so on).
create or replace function safety.severity(r safety.report_reason) returns int language sql immutable as $$
  select array_position(array['other','spam_selling','fake_profile','inappropriate_messages','unsafe','images_of_me','under_18']::safety.report_reason[], r);
$$;

create or replace function safety.open_case(reporter uuid, target uuid, p_match uuid, p_reason safety.report_reason,
                                            p_details text, p_evidence jsonb, p_priority smallint) returns uuid
language plpgsql volatile set search_path = '' as $$
declare cid uuid; rid uuid;
begin
  insert into safety.cases (subject_id, subject_ref, priority, sla_due_at)
  values (target, target, p_priority, now() + safety.sla(p_priority)) returning id into cid;
  insert into safety.reports (reporter_id, reported_id, subject_ref, match_id, reason, details, evidence, priority, case_id)
  values (reporter, target, target, p_match, p_reason, p_details, p_evidence, p_priority, cid)
  returning id into rid;
  insert into ops.outbox (topic, dedupe_key, payload)
  values ('report.created', 'report:'||rid, jsonb_build_object('case_id', cid, 'priority', p_priority));
  return rid;
end $$;

-- ---------------------------------------------------------------- hold keeps trips hidden
-- Covers the current trip, new check-ins and "Appear again" in one place.
create or replace function trip.hold_keeps_hidden() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.state = 'active' and exists (select 1 from core.accounts a where a.id = new.account_id and a.safety_hold_at is not null) then
    new.state := 'hidden';
    new.hidden_at := coalesce(new.hidden_at, now());
  end if;
  return new;
end $$;
create trigger hold_keeps_hidden before insert or update of state on trip.sessions
  for each row execute function trip.hold_keeps_hidden();

-- "Appear again" says why it can't, instead of silently staying hidden.
create or replace function api.set_hidden(p_hidden boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := core.require_active(); s trip.sessions;
begin
  s := trip.current_session(uid);
  if s.id is null then raise exception 'no_live_session'; end if;
  if not p_hidden and (select safety_hold_at from core.accounts where id = uid) is not null then raise exception 'on_hold'; end if;
  if p_hidden and s.state = 'active' then
    update trip.sessions set state = 'hidden', hidden_at = now() where id = s.id;
  elsif not p_hidden and s.state = 'hidden' then
    update trip.sessions set state = 'active', hidden_at = null where id = s.id;
  end if;
  insert into ops.audit_events (actor, action, target)
  values ('user:' || uid, case when p_hidden then 'trip_hidden' else 'trip_shown' end, 'session:' || s.id);
end $$;

-- ---------------------------------------------------------------- block, shared by api.block and api.report
create or replace function social.block_pair(uid uuid, target uuid) returns void
language plpgsql volatile set search_path = '' as $$
begin
  perform social.lock_pair(uid, target);
  insert into social.blocks (blocker_id, blocked_id) values (uid, target) on conflict do nothing;
  update social.matches set state = 'blocked', ended_at = now()
   where account_lo = least(uid, target) and account_hi = greatest(uid, target) and state = 'active';
  -- open meetups end; their vouchers follow by the meetup trigger (migration 0008)
  update social.meetups set state = 'cancelled', updated_at = now()
   where state in ('proposed', 'confirmed') and match_id in
     (select id from social.matches where account_lo = least(uid, target) and account_hi = greatest(uid, target));
  update social.likes set state = 'withdrawn'
   where state = 'pending' and (from_profile, to_profile) in
     (select a.id, b.id from core.profiles a, core.profiles b
       where (a.account_id = uid and b.account_id = target) or (a.account_id = target and b.account_id = uid));
  insert into ops.audit_events (actor, action, target) values ('user:' || uid, 'block', 'account:' || target);
end $$;

create or replace function api.block(p_profile uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := core.require_safety_caller(); target uuid;
begin
  select account_id into target from core.profiles where id = p_profile;
  if target is null or target = uid then raise exception 'bad_target'; end if;
  perform social.block_pair(uid, target);
end $$;

-- ---------------------------------------------------------------- report with evidence (HOP-091)
-- The chat's last 50 messages, the sender shown as reporter / reported.
create or replace function safety.chat_evidence(uid uuid, mid uuid) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('seq', x.seq, 'from', case when x.sender_id = uid then 'reporter' else 'reported' end,
                                               'kind', x.kind, 'body', x.body, 'at', x.created_at) order by x.seq), '[]')
  from (select * from social.messages where match_id = mid order by seq desc limit 50) x;
$$;

-- What the reporter saw, copied now: the profile's text and photos, and the chat. Kept with the report
-- for the retention period.
create or replace function safety.evidence(uid uuid, p_profile uuid, mid uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'profile', (select jsonb_build_object('id', p.id, 'version', p.version, 'intent', p.intent, 'first_name', p.first_name,
                  'headline', p.headline, 'role_title', p.role_title, 'company', p.company_name,
                  'photos', coalesce((select jsonb_agg(m.storage_key order by m.position) from core.profile_media m
                                      where m.profile_id = p.id and m.state in ('approved', 'pending_review')), '[]'),
                  'prompts', coalesce((select jsonb_agg(jsonb_build_object('q', pc.text, 'a', pp.answer) order by pp.position)
                                       from core.profile_prompts pp join core.prompt_catalogue pc on pc.id = pp.prompt_id
                                       where pp.profile_id = p.id), '[]'))
                from core.profiles p where p.id = p_profile),
    'messages', safety.chat_evidence(uid, mid),
    'copied_at', now());
$$;

-- Two "unsafe" or "under 18" reports from different people within a day put the account on hold,
-- logged on the case. A moderator lifts it.
create or replace function safety.maybe_hold(target uuid, cid uuid) returns void
language plpgsql volatile set search_path = '' as $$
begin
  if (select safety_hold_at from core.accounts where id = target) is not null then return; end if;
  if (select count(distinct reporter_id) from safety.reports
       where reported_id = target and reason in ('unsafe', 'under_18') and created_at > now() - interval '1 day') < 2 then return; end if;
  update core.accounts set safety_hold_at = now() where id = target;
  update trip.sessions set state = 'hidden', hidden_at = now() where account_id = target and state = 'active';
  insert into safety.actions (case_id, subject_id, subject_ref, kind, reason, actor_staff_id)
  values (cid, target, target, 'hide_content', 'auto-hide: 2+ independent unsafe/under-18 reports in 24 h, pending review',
          '00000000-0000-0000-0000-000000000000');   -- the system, not a person
end $$;

drop function if exists api.report(uuid, safety.report_reason, text);
-- Report someone; optionally block them in the same step. A second report about the same person within a
-- day adds to the open one instead of opening another case. "images_of_me" hides their photos at once.
create function api.report(p_profile uuid, p_reason safety.report_reason, p_details text default null, p_also_block boolean default false)
returns uuid language plpgsql security definer set search_path = '' as $$
declare uid uuid := core.require_safety_caller(); target uuid; mid uuid; rid uuid; cid uuid;
        v_details text := nullif(btrim(p_details), ''); pr smallint := safety.priority(p_reason);
begin
  select account_id into target from core.profiles where id = p_profile;
  if target is null or target = uid then raise exception 'bad_target'; end if;
  if char_length(v_details) > 1000 then raise exception 'details_too_long'; end if;
  select id into mid from social.matches where account_lo = least(uid, target) and account_hi = greatest(uid, target)
   order by created_at desc limit 1;

  select r.id, r.case_id into rid, cid from safety.reports r join safety.cases c on c.id = r.case_id
   where r.reporter_id = uid and r.reported_id = target and r.created_at > now() - interval '1 day'
     and c.state in ('open', 'in_review') order by r.created_at desc limit 1;
  if rid is not null then
    -- joins the open report; a more serious reason takes over and tightens the case's deadline
    update safety.reports set details = concat_ws(E'\n---\n', safety.reports.details, v_details),
           evidence = evidence || jsonb_build_object('again', coalesce(evidence->'again', '[]'::jsonb) ||
                        jsonb_build_object('reason', p_reason, 'at', now(), 'messages', safety.chat_evidence(uid, mid))),
           reason = case when safety.severity(p_reason) > safety.severity(reason) then p_reason else reason end,
           priority = least(priority, pr)
     where id = rid;
    update safety.cases set priority = pr, sla_due_at = least(sla_due_at, now() + safety.sla(pr)) where id = cid and pr < priority;
  else
    rid := safety.open_case(uid, target, mid, p_reason, v_details, safety.evidence(uid, p_profile, mid), pr);
    select case_id into cid from safety.reports where id = rid;
  end if;

  if p_reason = 'images_of_me' then
    update core.profile_media set state = 'pending_review'
     where state = 'approved' and profile_id in (select id from core.profiles where account_id = target);
  end if;
  if p_reason in ('unsafe', 'under_18') then perform safety.maybe_hold(target, cid); end if;
  if p_also_block then perform social.block_pair(uid, target); end if;
  return rid;
end $$;

-- Your reports and how far each has got, never with the other person's name (FR-08.3).
create or replace function api.my_reports()
returns table (report_id uuid, reason safety.report_reason, sent_at timestamptz, status text)
language sql stable security definer set search_path = '' as $$
  select r.id, r.reason, r.created_at,
         case c.state when 'open' then 'received' when 'in_review' then 'in_review' when 'escalated' then 'in_review'
                      when 'actioned' then 'action_taken' else 'closed' end
  from safety.reports r join safety.cases c on c.id = r.case_id
  where r.reporter_id = core.require_safety_caller()
  order by r.created_at desc limit 50;
$$;

-- ---------------------------------------------------------------- unmatch (part of HOP-073)
-- Ends the chat for both, quietly: no message, no reason. Any open meetup is cancelled.
create or replace function api.unmatch(p_match uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := core.require_safety_caller(); m social.matches;
begin
  m := social.my_match(p_match, uid);
  perform social.lock_pair(m.account_lo, m.account_hi);
  update social.matches set state = 'unmatched', ended_at = now() where id = p_match and state = 'active';
  update social.meetups set state = 'cancelled', updated_at = now() where match_id = p_match and state in ('proposed', 'confirmed');
  insert into ops.audit_events (actor, action, target) values ('user:' || uid, 'unmatch', 'match:' || p_match);
end $$;

-- Unmatched chats leave both lists (and the badges); matching again sets the state back to active.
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
  where uid in (m.account_lo, m.account_hi) and m.state not in ('blocked', 'unmatched')
    and not social.is_blocked(m.account_lo, m.account_hi)
    and not coalesce(r.archived, false)
  order by 4 desc, 12 desc;
end $$;

create or replace function api.badges() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := core.require_active();
begin
  return jsonb_build_object(
    'unread', (select coalesce(sum(greatest(m.last_seq - coalesce(r.last_read_seq, 0), 0)), 0)::int
               from social.matches m
               left join social.match_reads r on r.match_id = m.id and r.account_id = uid
               join core.accounts a on a.id = social.other_member(m, uid) and a.state = 'active'
               where uid in (m.account_lo, m.account_hi) and m.state not in ('blocked', 'unmatched')
                 and not social.is_blocked(m.account_lo, m.account_hi) and not coalesce(r.archived, false)),
    'likes', (select count(*)::int from unnest(enum_range(null::core.intent)) i, lateral social.likes_list(uid, i, false)));
end $$;

-- ---------------------------------------------------------------- blocked people (HOP-090)
create or replace function api.blocked_people()
returns table (block_id uuid, first_name text, blocked_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select b.id, a.first_name, b.created_at
  from social.blocks b join core.accounts a on a.id = b.blocked_id
  where b.blocker_id = core.require_safety_caller()
  order by b.created_at desc;
$$;

-- Removes the block only: they aren't told, and old chats and likes stay ended.
create or replace function api.unblock(p_block uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := core.require_safety_caller(); target uuid;
begin
  delete from social.blocks where id = p_block and blocker_id = uid returning blocked_id into target;
  if target is null then raise exception 'not_found'; end if;
  insert into ops.audit_events (actor, action, target) values ('user:' || uid, 'unblock', 'account:' || target);
end $$;

-- ---------------------------------------------------------------- grants
revoke all on function core.require_safety_caller(), safety.priority(safety.report_reason), safety.sla(smallint),
  safety.severity(safety.report_reason), trip.hold_keeps_hidden(), social.block_pair(uuid, uuid), safety.chat_evidence(uuid, uuid),
  safety.evidence(uuid, uuid, uuid), safety.maybe_hold(uuid, uuid) from public, anon, authenticated;
revoke all on function api.set_hidden(boolean), api.block(uuid), api.report(uuid, safety.report_reason, text, boolean),
  api.my_reports(), api.unmatch(uuid), api.blocked_people(), api.unblock(uuid), api.chats(), api.badges() from public, anon;
grant execute on function api.set_hidden(boolean), api.block(uuid), api.report(uuid, safety.report_reason, text, boolean),
  api.my_reports(), api.unmatch(uuid), api.blocked_people(), api.unblock(uuid), api.chats(), api.badges() to authenticated;
