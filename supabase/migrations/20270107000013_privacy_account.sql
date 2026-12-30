-- Hopover · privacy centre, download my data, pause and delete account (HOP-110, HOP-111, HOP-112).
-- Plan: docs/plans/10-you-and-settings.md (PR #12).

-- An account that may manage itself: onboarding, active or paused (not banned, deleting or deleted).
create or replace function core.require_owner() returns uuid
language plpgsql stable set search_path = '' as $$
declare uid uuid := auth.uid(); st core.account_state;
begin
  if uid is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  select state into st from core.accounts where id = uid;
  if st is null or st not in ('onboarding', 'active', 'paused') then raise exception 'account_not_active' using errcode = '42501'; end if;
  return uid;
end $$;

-- ---------------------------------------------------------------- consents (DPDP: one per purpose, history kept)
-- Check-in location is required to use the app, so it is shown as on and can't be turned off here.
create or replace function api.my_consents()
returns table (purpose core.consent_purpose, granted boolean, required boolean, changed_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.purpose, p.purpose = 'location_checkin' or coalesce(c.granted, false), p.purpose = 'location_checkin', c.created_at
  from unnest(array['location_checkin','selfie_verification','personalisation','analytics','marketing']::core.consent_purpose[])
       with ordinality p(purpose, o)
  left join lateral (select x.granted, x.created_at from core.consents x
                     where x.account_id = core.require_owner() and x.purpose = p.purpose
                     order by x.created_at desc, x.id desc limit 1) c on true
  order by p.o;
$$;

create or replace function api.set_consent(p_purpose core.consent_purpose, p_granted boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := core.require_owner();
begin
  if p_purpose = 'location_checkin' then raise exception 'consent_required'; end if;
  if p_purpose = 'same_flight' then raise exception 'bad_consent'; end if;   -- not offered yet
  if p_granted is null then raise exception 'bad_consent'; end if;
  -- the history only grows when something changes
  if (select x.granted from core.consents x where x.account_id = uid and x.purpose = p_purpose
      order by x.created_at desc, x.id desc limit 1) is not distinct from p_granted then return; end if;
  insert into core.consents (account_id, purpose, granted, notice_version, source) values (uid, p_purpose, p_granted, 1, 'app');
end $$;

-- ---------------------------------------------------------------- download my data
-- One open request at a time. A worker builds the file and emails the link (outbox 'email.export');
-- until that worker exists (hosted setup) the request stays at 'requested'.
create or replace function api.my_export()
returns table (id uuid, state text, created_at timestamptz, expires_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select r.id, r.state, r.created_at, r.expires_at from ops.data_requests r
  where r.account_id = core.require_owner() and r.kind = 'export'
    and (r.state in ('requested', 'preparing') or (r.state in ('ready', 'sent') and r.expires_at > now()))
  order by r.created_at desc limit 1;
$$;

create or replace function api.request_export() returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := core.require_owner(); rid uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended('export:' || uid, 0));
  select r.id into rid from ops.data_requests r
   where r.account_id = uid and r.kind = 'export' and r.state in ('requested', 'preparing');
  if rid is not null then return rid; end if;   -- one open request at a time
  insert into ops.data_requests (account_id, kind) values (uid, 'export') returning id into rid;
  insert into ops.outbox (topic, dedupe_key, payload) values ('email.export', 'export:' || rid, jsonb_build_object('request_id', rid));
  return rid;
end $$;

create or replace function api.cancel_export() returns void
language plpgsql security definer set search_path = '' as $$
begin
  update ops.data_requests set state = 'cancelled'
   where account_id = core.require_owner() and kind = 'export' and state in ('requested', 'preparing');
end $$;

-- ---------------------------------------------------------------- leaving: open meetups
-- Pausing or deleting cancels your open meetups, with the usual card in the chat while it's still open
-- (so call this before ending the trip), so the other person isn't left waiting.
create or replace function core.cancel_open_meetups(uid uuid) returns void
language plpgsql set search_path = '' as $$
declare mu social.meetups; m social.matches;
begin
  for mu in
    update social.meetups u set state = 'cancelled', updated_at = now() from social.matches x
     where x.id = u.match_id and uid in (x.account_lo, x.account_hi) and u.state in ('proposed', 'confirmed')
    returning u.*
  loop
    select * into m from social.matches where id = mu.match_id;
    if social.chat_open(m) then perform social.post_card(mu, uid, 'cancelled', 'cancelled the meetup'); end if;
  end loop;
end $$;

-- What pausing and deleting both do: cancel open meetups (first, while chats are still open),
-- end the trip, and stop any data export in progress.
create or replace function core.leave_app(uid uuid) returns void
language plpgsql set search_path = '' as $$
begin
  perform core.cancel_open_meetups(uid);
  update trip.sessions set state = 'ended', ended_at = now() where account_id = uid and state in ('active', 'hidden');
  update ops.data_requests set state = 'cancelled' where account_id = uid and kind = 'export' and state in ('requested', 'preparing');
end $$;

-- ---------------------------------------------------------------- pause
-- Paused: hidden everywhere (discovery, likes and chats only list active accounts), trip ended,
-- open meetups cancelled.
-- Matches and chats are kept for when you come back.
create or replace function api.pause_account() returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := core.require_active();
begin
  perform core.leave_app(uid);
  update core.accounts set state = 'paused', updated_at = now() where id = uid;
  insert into ops.audit_events (actor, action, target) values ('user:' || uid, 'account_paused', 'self');
end $$;

create or replace function api.resume_account() returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := core.require_owner();
begin
  update core.accounts set state = 'active', updated_at = now() where id = uid and state = 'paused';
  if not found then raise exception 'not_paused'; end if;
  insert into ops.audit_events (actor, action, target) values ('user:' || uid, 'account_resumed', 'self');
end $$;

-- ---------------------------------------------------------------- delete
-- Closes the account at once: hidden everywhere, trip ended, open meetups cancelled, export stopped.
-- core.erase_closed_accounts erases it 30 days later. Safety reports made by or about the person are
-- kept until their own retain_until (180 days, IT Rules 3(1)(g)) with the account link cleared; the
-- retention job (HOP-115) erases them then. api.closed_account gives the dates to show.
create or replace function api.request_deletion(p_reason text, p_details text default null)
returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := core.require_owner();
begin
  if p_reason is null or p_reason not in ('met_someone','not_enough_people','too_many_notifications','privacy','not_travelling','other') then
    raise exception 'bad_reason'; end if;
  perform core.leave_app(uid);
  update core.accounts set state = 'deleting', deletion_requested_at = now(), updated_at = now() where id = uid;
  insert into ops.audit_events (actor, action, target, reason, payload)
  values ('user:' || uid, 'account_deletion_requested', 'self', p_reason, jsonb_build_object('details', left(p_details, 500)));
end $$;

-- What the "Safe travels" screen shows to a closed account that signs in before it is erased.
create or replace function api.closed_account()
returns table (closed_at timestamptz, erase_by date, reports_kept_until date)
language sql stable security definer set search_path = '' as $$
  select a.deletion_requested_at, (a.deletion_requested_at + interval '30 days')::date,
         (select max(r.retain_until)::date from safety.reports r where r.subject_ref = a.id or r.reporter_id = a.id)
  from core.accounts a where a.id = auth.uid() and a.state = 'deleting';
$$;

-- Run daily by the scheduler (hosted setup). Erases accounts closed 30+ days ago. First, for each one:
-- the sign-up record goes to safety.registration_archive, encrypted, for 180 days (IT Rules), and its
-- photos are queued for removal from storage. Then the auth user goes, which removes everything that
-- belongs to it. The archive key comes from the setting app.archive_key (from Vault in the hosted setup);
-- without it the job erases nothing.
create or replace function core.erase_closed_accounts() returns int
language plpgsql security definer set search_path = '' as $$
declare k text := nullif(current_setting('app.archive_key', true), ''); ids uuid[]; n int;
begin
  if k is null then raise exception 'archive_key_missing'; end if;
  ids := array(select a.id from core.accounts a where a.state = 'deleting' and a.deletion_requested_at < now() - interval '30 days');
  insert into safety.registration_archive (account_ref, details_enc, closed_at)
  select d.id, extensions.pgp_sym_encrypt(jsonb_build_object(
           'first_name', d.first_name, 'birth_date', d.birth_date, 'country', d.country_code,
           'phone', (select to_jsonb(u) ->> 'phone' from auth.users u where u.id = d.id),
           'signed_up_at', d.created_at, 'house_rules_version', d.house_rules_version,
           'house_rules_accepted_at', d.house_rules_accepted_at)::text, k),
         d.deletion_requested_at
  from core.accounts d where d.id = any(ids)
  on conflict (account_ref) do nothing;
  insert into ops.outbox (topic, dedupe_key, payload)
  select 'storage.delete', 'erase:' || d.id,
         jsonb_build_object('bucket', 'profile-photos', 'keys',
           coalesce((select jsonb_agg(m.storage_key) from core.profile_media m join core.profiles p on p.id = m.profile_id
                     where p.account_id = d.id), '[]'))
  from core.accounts d where d.id = any(ids)
  on conflict (dedupe_key) do nothing;
  delete from auth.users u where u.id = any(ids);
  get diagnostics n = row_count;
  return n;
end $$;

-- ---------------------------------------------------------------- grants
revoke all on function core.require_owner(), core.cancel_open_meetups(uuid), core.leave_app(uuid), core.erase_closed_accounts() from public, anon, authenticated;
revoke all on function api.my_consents(), api.set_consent(core.consent_purpose, boolean), api.my_export(), api.request_export(),
  api.cancel_export(), api.pause_account(), api.resume_account(), api.request_deletion(text, text), api.closed_account() from public, anon;
grant execute on function api.my_consents(), api.set_consent(core.consent_purpose, boolean), api.my_export(), api.request_export(),
  api.cancel_export(), api.pause_account(), api.resume_account(), api.request_deletion(text, text), api.closed_account() to authenticated;
