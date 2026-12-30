-- Hopover · staff console: sign-in checks, overview, moderation queue and case decisions
-- (HOP-140, HOP-141). Plan: docs/plans/11-staff-console.md (PR #13).
--
-- The console calls only `staff.*` functions (PostgREST exposes the schema). Each one checks that the
-- caller is active staff with the right role, has passed the second factor (aal2), and writes an audit
-- row. Travellers can't call them, and staff get nothing extra from `api.*`.

create schema if not exists staff;
-- The console reads the audit log by who did what lately, and by case.
create index if not exists audit_events_actor on ops.audit_events (actor, action, created_at desc);
create index if not exists audit_events_target on ops.audit_events (target);
grant usage on schema staff to authenticated;
alter default privileges in schema staff revoke execute on functions from public;

-- ---------------------------------------------------------------- who is calling
-- The session's assurance level: aal2 once the second factor is passed. Read from the request's JWT
-- claims (what auth.jwt() returns), so it works without the auth service's helpers too.
create or replace function core.jwt_aal() returns text language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb->>'aal', '');
$$;

-- Active staff with one of the roles (admin passes every check) and, unless told otherwise, the second
-- factor. Errors: not_staff, mfa_required.
create or replace function core.require_staff(roles ops.staff_role[], need_mfa boolean default true) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid(); r ops.staff_role[];
begin
  if uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  select s.roles into r from ops.staff s where s.user_id = uid and s.active;
  if r is null or not (r && (roles || 'admin'::ops.staff_role)) then raise exception 'not_staff' using errcode = '42501'; end if;
  if need_mfa and core.jwt_aal() <> 'aal2' then raise exception 'mfa_required' using errcode = '42501'; end if;
  return uid;
end $$;

-- The airports a staff member works on (null: all of them), and whether a case falls inside them. A
-- case belongs to the airport of the reported person's latest trip (none yet: visible to everyone).
create or replace function core.staff_airports(uid uuid) returns uuid[]
language sql stable security definer set search_path = '' as $$ select nullif(airports, '{}') from ops.staff where user_id = uid $$;
create or replace function core.case_airport(subject uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select s.airport_id from trip.sessions s where s.account_id = subject order by s.created_at desc limit 1;
$$;
-- Is a case about this person inside these airports? scope null = all airports.
create or replace function core.in_scope(scope uuid[], subject uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select scope is null or coalesce(core.case_airport(subject) = any(scope), true);
$$;
-- Refuses a case outside the caller's airports (as if it didn't exist).
create or replace function core.require_case(uid uuid, p_case uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from safety.cases c where c.id = p_case
                 and core.in_scope(core.staff_airports(uid), c.subject_ref)) then raise exception 'no_case'; end if;
end $$;

create or replace function core.staff_audit(uid uuid, act text, tgt text, why text default null, extra jsonb default null) returns void
language sql volatile security definer set search_path = '' as $$
  insert into ops.audit_events (actor, action, target, reason, payload) values ('staff:' || uid, act, tgt, why, extra);
$$;

-- What staff see instead of an account id, as in the kit ("#8F21"): 4 characters of a hash of it, so
-- ids that share a prefix still look different. Not secret, just short.
create or replace function core.short_ref(id uuid) returns text language sql immutable as $$ select '#' || upper(left(md5(id::text), 4)) $$;
-- A staff member's display name: the part of their email before the @.
create or replace function core.staff_name(uid uuid) returns text
language sql stable security definer set search_path = '' as $$ select split_part(email, '@', 1) from auth.users where id = uid $$;

-- ---------------------------------------------------------------- me (no second factor needed: the console asks for it)
create or replace function staff.me() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := core.require_staff(array['support','moderator','operations','partner_manager','finance']::ops.staff_role[], false);
begin
  return jsonb_build_object('name', core.staff_name(uid), 'roles', (select roles from ops.staff where user_id = uid),
                            'mfa', core.jwt_aal() = 'aal2');
end $$;

-- ---------------------------------------------------------------- overview (counts only, nobody is located)
create or replace function staff.overview() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := core.require_staff(array['support','moderator','operations','partner_manager','finance']::ops.staff_role[]);
        day timestamptz := date_trunc('day', now()); scope uuid[] := core.staff_airports(uid);
begin
  return (select jsonb_build_object(
    'live', l.n, 'live_dating', l.dating, 'live_networking', l.networking,
    'zones', coalesce((select jsonb_agg(to_jsonb(g) order by g.airport, g.zone) from (
                         select a.iata::text airport, z.code zone, z.label,
                                count(*) filter (where 'dating' = any(s.live_intents)) dating,
                                count(*) filter (where 'networking' = any(s.live_intents)) networking
                         from trip.sessions s join geo.zones z on z.id = s.zone_id join geo.airports a on a.id = s.airport_id
                         where s.state = 'active' and s.free_until > now() and (scope is null or s.airport_id = any(scope))
                         group by a.iata, z.code, z.label) g), '[]'),
    'matches_today', (select count(*) from social.matches where created_at >= day and (scope is null or airport_id = any(scope))),
    'meetups_today', (select count(*) from social.meetups where created_at >= day and state in ('confirmed','completed')),
    'open_cases', k.open, 'past_target', k.late, 'urgent', k.urgent,
    'checkins', (select jsonb_build_object('great', count(*) filter (where outcome = 'great'), 'fine', count(*) filter (where outcome = 'fine'),
                                           'unsafe', count(*) filter (where outcome = 'unsafe'))
                 from social.meetup_checkins where created_at >= day),
    'recent', coalesce((select jsonb_agg(jsonb_build_object('at', e.created_at, 'who', core.staff_name(substr(e.actor, 7)::uuid),
                          'action', e.action, 'target', e.target) order by e.created_at desc)
                        from (select * from ops.audit_events where actor like 'staff:%' order by created_at desc limit 8) e), '[]'))
  from (select count(*) n, count(*) filter (where 'dating' = any(live_intents)) dating,
               count(*) filter (where 'networking' = any(live_intents)) networking
        from trip.sessions where state = 'active' and free_until > now() and (scope is null or airport_id = any(scope))) l,
       (select count(*) filter (where state in ('open','in_review','escalated')) open,
               count(*) filter (where state in ('open','in_review') and sla_due_at < now()) late,
               count(*) filter (where state in ('open','in_review') and priority = 0) urgent
        from safety.cases c where state in ('open','in_review','escalated') and core.in_scope(scope, c.subject_ref)) k);
end $$;

-- ---------------------------------------------------------------- the queue
-- tab: open (open + in review), mine, escalated, closed. search: a case id or a short account ref.
create or replace function staff.cases(p_tab text default 'open', p_search text default null)
returns table (case_id uuid, ref text, priority smallint, reason safety.report_reason, reports int, state safety.case_state,
               sla_due_at timestamptz, owner text, created_at timestamptz, on_hold boolean)
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := core.require_staff(array['moderator']::ops.staff_role[]); q text := upper(btrim(coalesce(p_search, ''), ' #'));
        scope uuid[] := core.staff_airports(uid);
begin
  return query
  select c.id, core.short_ref(c.subject_ref), c.priority,
         (select r.reason from safety.reports r where r.case_id = c.id order by safety.severity(r.reason) desc limit 1),
         (select count(*)::int from safety.reports r where r.subject_ref = c.subject_ref and r.created_at > now() - interval '30 days'),
         c.state, c.sla_due_at, case when c.assignee is not null then core.staff_name(c.assignee) end, c.created_at,
         (select a.safety_hold_at is not null from core.accounts a where a.id = c.subject_id)
  from safety.cases c
  where case p_tab when 'open' then c.state in ('open','in_review')
                   when 'mine' then c.assignee = uid and c.state in ('open','in_review','escalated')
                   when 'escalated' then c.state = 'escalated'
                   else c.state in ('actioned','dismissed') end
    and (q = '' or upper(c.id::text) like q || '%' or core.short_ref(c.subject_ref) = '#' || q)
    and core.in_scope(scope, c.subject_ref)
  order by case when p_tab = 'closed' then null else c.priority end, case when p_tab = 'closed' then null else c.sla_due_at end,
           c.closed_at desc nulls last
  limit 200;
end $$;

-- ---------------------------------------------------------------- one case
-- Only what the reports attached (copied at report time), never the live chat. Photos are left out here:
-- staff.case_photos reveals them, logged. Reporters are never named.
create or replace function staff.case(p_case uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := core.require_staff(array['moderator']::ops.staff_role[]); c safety.cases; a core.accounts;
begin
  perform core.require_case(uid, p_case);
  select * into c from safety.cases where id = p_case;
  select * into a from core.accounts where id = c.subject_id;
  -- one view row per staff member per case every few minutes (the page reloads after each step)
  if not exists (select 1 from ops.audit_events e where e.actor = 'staff:' || uid and e.action = 'case_viewed'
                   and e.target = 'case:' || c.id and e.created_at > now() - interval '5 minutes') then
    perform core.staff_audit(uid, 'case_viewed', 'case:' || c.id);
  end if;
  return jsonb_build_object(
    'case_id', c.id, 'ref', core.short_ref(c.subject_ref), 'priority', c.priority, 'state', c.state,
    'sla_due_at', c.sla_due_at, 'created_at', c.created_at, 'closed_at', c.closed_at,
    'owner', case when c.assignee is not null then core.staff_name(c.assignee) end, 'mine', c.assignee = uid,
    'account', case when a.id is not null then jsonb_build_object(
        'state', a.state, 'on_hold', a.safety_hold_at is not null, 'verified', a.is_selfie_verified,
        'age', extract(year from age(a.birth_date))::int, 'joined', a.created_at,
        'profiles', (select jsonb_agg(jsonb_build_object('intent', p.intent, 'gender', p.gender)) from core.profiles p where p.account_id = a.id),
        'trips', (select count(*) from trip.sessions s where s.account_id = a.id),
        'prior_actions', (select count(*) from safety.actions x where x.subject_ref = c.subject_ref and x.case_id is distinct from c.id
                            and x.actor_staff_id <> '00000000-0000-0000-0000-000000000000')) end,
    'reports', (select jsonb_agg(jsonb_build_object(
                   'reason', r.reason, 'details', r.details, 'at', r.created_at,
                   'messages', coalesce(r.evidence->'messages', '[]'),
                   'again', coalesce(r.evidence->'again', '[]'),
                   'profile', (r.evidence->'profile') - 'photos' - 'id',
                   'photo_count', jsonb_array_length(coalesce(r.evidence->'profile'->'photos', '[]'))) order by r.created_at)
                from safety.reports r where r.case_id = c.id),
    'trail', (select jsonb_agg(t order by t->>'at') from (
                select jsonb_build_object('at', r.created_at, 'what', 'Report filed · ' || replace(r.reason::text, '_', ' ')) t from safety.reports r where r.case_id = c.id
                union all
                select jsonb_build_object('at', x.created_at, 'what',
                         case when x.actor_staff_id = '00000000-0000-0000-0000-000000000000' then 'System: ' else core.staff_name(x.actor_staff_id) || ': ' end
                         || replace(x.kind::text, '_', ' ') || ' · ' || x.reason) from safety.actions x where x.case_id = c.id
                union all
                select jsonb_build_object('at', e.created_at, 'what', core.staff_name(substr(e.actor, 7)::uuid) || ' · ' || replace(e.action, '_', ' '))
                from ops.audit_events e where e.target = 'case:' || c.id
                 -- decisions show as actions above; views are too many to list
                 and e.action in ('case_taken', 'case_dismissed', 'evidence_photos_viewed')) x));
end $$;

-- The evidence photos' storage keys, for the console to open with short-lived links. Logged; the storage
-- policy below lets this staff member read exactly these files for 10 minutes.
create or replace function staff.case_photos(p_case uuid) returns text[]
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := core.require_staff(array['moderator']::ops.staff_role[]); keys text[];
begin
  perform core.require_case(uid, p_case);
  select array_agg(distinct k) into keys from safety.reports r, jsonb_array_elements_text(coalesce(r.evidence->'profile'->'photos', '[]')) k
   where r.case_id = p_case;
  perform core.staff_audit(uid, 'evidence_photos_viewed', 'case:' || p_case, null, jsonb_build_object('keys', to_jsonb(coalesce(keys, '{}'))));
  return coalesce(keys, '{}');
end $$;

create or replace function core.staff_may_read_photo(key text) returns boolean
language sql stable security definer set search_path = '' as $$
  select core.jwt_aal() = 'aal2' and exists (
    select 1 from ops.audit_events e
    where e.actor = 'staff:' || auth.uid() and e.action = 'evidence_photos_viewed' and e.created_at > now() - interval '10 minutes'
      and e.payload->'keys' ? key);
$$;

-- ---------------------------------------------------------------- working a case
create or replace function staff.take_case(p_case uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := core.require_staff(array['moderator']::ops.staff_role[]);
begin
  perform core.require_case(uid, p_case);
  update safety.cases set assignee = uid, state = case when state = 'open' then 'in_review'::safety.case_state else state end
   where id = p_case and state in ('open', 'in_review', 'escalated');
  if not found then raise exception 'case_closed'; end if;
  perform core.staff_audit(uid, 'case_taken', 'case:' || p_case);
end $$;

-- warn · hide_content (removes the reported photos and prompts, kept as evidence) · suspend (7 days) ·
-- ban (account and phone) · restore (lifts a hold or a suspension) · escalate_legal (case stays open).
-- A reason is required. Every outcome but escalation closes the case as actioned, and the reporter's
-- "Your reports" shows it. p_tell_reporter queues a push without names.
create or replace function staff.decide(p_case uuid, p_kind safety.action_kind, p_reason text, p_tell_reporter boolean default true)
returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := core.require_staff(array['moderator']::ops.staff_role[]); c safety.cases; who uuid; why text := btrim(coalesce(p_reason, ''));
begin
  if char_length(why) < 5 then raise exception 'reason_required'; end if;
  perform core.require_case(uid, p_case);
  select * into c from safety.cases where id = p_case for update;
  if c.id is null then raise exception 'no_case'; end if;
  if c.state in ('actioned', 'dismissed') then raise exception 'case_closed'; end if;
  who := c.subject_id;   -- null if the account is gone; the case can still be closed

  if who is not null then
    case p_kind
      when 'warn' then null;
      when 'hide_content' then
        -- the photos the reports saw, and the prompts of the reported profile, kept as removed content
        with gone as (
          update core.profile_media m set state = 'rejected' from core.profiles p
           where p.id = m.profile_id and p.account_id = who and m.state in ('approved', 'pending_review')
             and exists (select 1 from safety.reports r where r.case_id = c.id and r.evidence->'profile'->'photos' ? m.storage_key)
          returning m.storage_key)
        insert into safety.removed_content (subject_ref, case_id, kind, evidence_key) select c.subject_ref, c.id, 'photo', storage_key from gone;
        with gone as (
          delete from core.profile_prompts q
           where q.profile_id in (select (r.evidence->'profile'->>'id')::uuid from safety.reports r where r.case_id = c.id)
          returning q.prompt_id, q.answer)
        insert into safety.removed_content (subject_ref, case_id, kind, snapshot)
        select c.subject_ref, c.id, 'prompt', jsonb_build_object('prompt_id', prompt_id, 'answer', answer) from gone;
        -- a profile left below what going live needs drops out of the deck until it's fixed
        update core.profiles p set is_visible = false, updated_at = now()
         where p.account_id = who and p.is_visible and not core.profile_ready(p);
        update core.accounts set safety_hold_at = null where id = who;
      when 'suspend' then
        perform core.leave_app(who);   -- cancels open meetups (with the chat card) and ends the trip
        update core.accounts set state = 'suspended', updated_at = now() where id = who and state in ('active', 'paused', 'onboarding');
      when 'ban' then
        perform core.leave_app(who);
        update core.accounts set state = 'banned', updated_at = now() where id = who;
        update social.matches set state = 'closed', ended_at = now() where who in (account_lo, account_hi) and state = 'active';
        insert into safety.ban_list (phone_hash, reason) values (core.phone_hash(who), 'case ' || c.id || ': ' || left(why, 200));
      when 'restore' then
        update core.accounts set safety_hold_at = null, state = case when state = 'suspended' then 'active'::core.account_state else state end,
               updated_at = now() where id = who;
      when 'escalate_legal' then null;
    end case;
  end if;

  insert into safety.actions (case_id, subject_id, subject_ref, kind, until, reason, actor_staff_id)
  values (c.id, who, c.subject_ref, p_kind, case when p_kind = 'suspend' then now() + interval '7 days' end, why, uid);
  update safety.cases set state = case when p_kind = 'escalate_legal' then 'escalated'::safety.case_state else 'actioned' end,
         closed_at = case when p_kind = 'escalate_legal' then null else now() end, assignee = coalesce(assignee, uid)
   where id = c.id;
  if p_tell_reporter and p_kind <> 'escalate_legal' then
    insert into ops.outbox (topic, dedupe_key, payload)
    select 'push.report_outcome', 'outcome:' || r.id, jsonb_build_object('to', r.reporter_id, 'report_id', r.id)
      from safety.reports r where r.case_id = c.id and r.reporter_id is not null
    on conflict (dedupe_key) do nothing;
  end if;
  perform core.staff_audit(uid, 'case_' || p_kind, 'case:' || c.id, why);
end $$;

-- No action needed: the case closes as dismissed and any safety hold is lifted.
create or replace function staff.dismiss(p_case uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := core.require_staff(array['moderator']::ops.staff_role[]); c safety.cases;
begin
  if char_length(btrim(coalesce(p_reason, ''))) < 5 then raise exception 'reason_required'; end if;
  perform core.require_case(uid, p_case);
  update safety.cases set state = 'dismissed', closed_at = now(), assignee = coalesce(assignee, uid)
   where id = p_case and state in ('open', 'in_review', 'escalated') returning * into c;
  if c.id is null then raise exception 'case_closed'; end if;
  update core.accounts set safety_hold_at = null where id = c.subject_id
     and not exists (select 1 from safety.cases o where o.subject_id = c.subject_id and o.id <> c.id and o.state in ('open','in_review','escalated'));
  perform core.staff_audit(uid, 'case_dismissed', 'case:' || c.id, btrim(p_reason));
end $$;

-- Sign-up refuses a phone number a moderator banned (staff.decide 'ban' adds it to safety.ban_list).
create or replace function api.start_account(p_first_name text, p_birth_date date) returns text
language plpgsql security definer set search_path = '' as $$
declare uid uuid := core.my_uid(); ph bytea := core.phone_hash(uid); name text := btrim(p_first_name);
begin
  if exists (select 1 from core.accounts where id = uid) then raise exception 'already_started'; end if;
  if exists (select 1 from safety.age_blocks where phone_hash = ph) then raise exception 'age_blocked'; end if;
  if exists (select 1 from safety.ban_list where phone_hash = ph) then raise exception 'banned'; end if;   -- a staff ban covers the phone
  if name is null or char_length(name) not between 1 and 30 or regexp_replace(name, '[ ''’-]', '', 'g') !~ '^[^[:digit:][:punct:][:space:][:cntrl:]]+$' then
    raise exception 'bad_name'; end if;   -- no digits or symbols; works for Devanagari and other scripts
  if p_birth_date is null or p_birth_date > current_date or p_birth_date < current_date - interval '100 years' then
    raise exception 'bad_birth_date'; end if;
  if p_birth_date > (now() at time zone 'utc')::date - interval '18 years' then
    insert into safety.age_blocks (phone_hash) values (ph) on conflict do nothing;
    insert into ops.audit_events (actor, action, target) values ('user:' || uid, 'age_blocked', 'signup');
    return 'age_blocked';
  end if;
  insert into core.accounts (id, state, birth_date, first_name, onboarding_step) values (uid, 'onboarding', p_birth_date, name, 3);
  return 'ok';
end $$;

-- Run by the scheduler (hosted setup): a 7-day suspension ends on its own.
create or replace function core.lift_suspensions() returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  update core.accounts a set state = 'active', updated_at = now()
   where a.state = 'suspended'
     and not exists (select 1 from safety.actions x where x.subject_id = a.id and x.kind = 'suspend' and x.until > now());
  get diagnostics n = row_count;
  return n;
end $$;

-- ---------------------------------------------------------------- storage: evidence photos for staff
do $$ begin
  if to_regclass('storage.objects') is null or to_regclass('storage.buckets') is null then
    raise notice 'storage not present, skipping staff photo policy'; return; end if;
  execute $p$create policy "staff: evidence photos" on storage.objects for select to authenticated
    using (bucket_id = 'profile-photos' and core.staff_may_read_photo(name))$p$;
end $$;

-- ---------------------------------------------------------------- grants
revoke all on function core.staff_airports(uuid), core.case_airport(uuid), core.in_scope(uuid[], uuid), core.require_case(uuid, uuid),
  core.jwt_aal(), core.require_staff(ops.staff_role[], boolean), core.staff_audit(uuid, text, text, text, jsonb),
  core.staff_name(uuid), core.lift_suspensions() from public, anon, authenticated;
grant execute on function core.staff_may_read_photo(text) to authenticated;   -- used by the storage policy
revoke all on function staff.me(), staff.overview(), staff.cases(text, text), staff.case(uuid), staff.case_photos(uuid),
  staff.take_case(uuid), staff.decide(uuid, safety.action_kind, text, boolean), staff.dismiss(uuid, text) from public, anon;
grant execute on function staff.me(), staff.overview(), staff.cases(text, text), staff.case(uuid), staff.case_photos(uuid),
  staff.take_case(uuid), staff.decide(uuid, safety.action_kind, text, boolean), staff.dismiss(uuid, text) to authenticated;
