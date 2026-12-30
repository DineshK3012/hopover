-- Privacy centre, download my data, pause and delete (migration 0013).
\set ON_ERROR_STOP 1
set search_path = public, extensions;
begin;

insert into geo.airports (id, iata, name, city, country_code, tz, geofence, is_live, source, is_test) values
 ('a0000000-0000-0000-0000-0000000000ff','ZZQ','Test','Test','IN','Asia/Kolkata',
  st_multi(st_makeenvelope(34.0,34.0,34.1,34.1,4326))::geography, true, 'test', true);
insert into geo.terminals (id, airport_id, code, name, geofence, source) values
 ('b0000000-0000-0000-0000-0000000000ff','a0000000-0000-0000-0000-0000000000ff','T1','Test terminal',
  st_multi(st_makeenvelope(34.04,34.04,34.06,34.06,4326))::geography, 'test');
insert into geo.zones (id, terminal_id, side, pax_area, code, label) values
 ('c0000000-0000-0000-0000-0000000000f1','b0000000-0000-0000-0000-0000000000ff','airside','domestic','A','Pier A');
insert into geo.venues (id, zone_id, name, category, landmark, min_age, is_public) values
 ('d0000000-0000-0000-0000-0000000000f1','c0000000-0000-0000-0000-0000000000f1','Test Café','cafe','by gate A1',0,true);
alter table auth.users add column if not exists phone text;
insert into auth.users (id, aud, role) values
 ('a1111111-0000-4000-8000-0000000000f1','authenticated','authenticated'),
 ('b2222222-0000-4000-8000-0000000000f2','authenticated','authenticated');
insert into core.accounts (id, state, first_name, birth_date) values
 ('a1111111-0000-4000-8000-0000000000f1','active','Una','1995-01-01'),
 ('b2222222-0000-4000-8000-0000000000f2','active','Vik','1994-01-01');
insert into core.profiles (id, account_id, intent, first_name, gender, show_me) values
 ('a1111111-0000-4000-8000-00000000f0a1','a1111111-0000-4000-8000-0000000000f1','dating','Una','woman','{man}'),
 ('b2222222-0000-4000-8000-00000000f0b1','b2222222-0000-4000-8000-0000000000f2','dating','Vik','man','{woman}');
insert into trip.sessions (account_id, airport_id, terminal_id, zone_id, side, pax_area, live_intents, verified_at, free_until, hard_expires_at)
select id, 'a0000000-0000-0000-0000-0000000000ff', 'b0000000-0000-0000-0000-0000000000ff', 'c0000000-0000-0000-0000-0000000000f1',
       'airside', 'domestic', '{dating}', now(), now() + interval '2 hours', now() + interval '3 hours'
  from core.accounts where id in ('a1111111-0000-4000-8000-0000000000f1','b2222222-0000-4000-8000-0000000000f2');
insert into social.matches (id, account_lo, account_hi, intent, airport_id) values
 ('e0000000-0000-4000-8000-0000000000f1','a1111111-0000-4000-8000-0000000000f1','b2222222-0000-4000-8000-0000000000f2','dating','a0000000-0000-0000-0000-0000000000ff');
insert into social.meetups (id, match_id, venue_id, starts_at, ends_by, proposed_by, state)
select 'e1000000-0000-4000-8000-0000000000f1','e0000000-0000-4000-8000-0000000000f1', v.id, now() + interval '20 minutes', now() + interval '80 minutes',
       'b2222222-0000-4000-8000-0000000000f2','confirmed'
from (select 'd0000000-0000-0000-0000-0000000000f1'::uuid id) v;
-- Vik reported Una earlier; the report must outlive her account.
insert into safety.reports (id, reporter_id, reported_id, subject_ref, reason, priority)
values ('e2000000-0000-4000-8000-0000000000f1','b2222222-0000-4000-8000-0000000000f2','a1111111-0000-4000-8000-0000000000f1',
        'a1111111-0000-4000-8000-0000000000f1','spam_selling', 2);

set local role authenticated;
set local request.jwt.claims = '{"sub":"a1111111-0000-4000-8000-0000000000f1","role":"authenticated"}';
set local request.jwt.claim.sub = 'a1111111-0000-4000-8000-0000000000f1';

-- ---- consents
do $$ declare r record; n int; begin
  select * into r from api.my_consents() where purpose = 'location_checkin';
  if not r.granted or not r.required then raise exception 'FAIL: check-in location not shown as required'; end if;
  if (select granted from api.my_consents() where purpose = 'marketing') then raise exception 'FAIL: marketing on by default'; end if;
  perform api.set_consent('marketing', true);
  perform api.set_consent('marketing', true);           -- no change, no new row
  perform api.set_consent('marketing', false);
  if (select granted from api.my_consents() where purpose = 'marketing') then raise exception 'FAIL: marketing still on'; end if;
  begin perform api.set_consent('location_checkin', false); raise exception 'FAIL: required consent turned off';
  exception when others then if sqlerrm <> 'consent_required' then raise; end if; end;
  perform set_config('hop.n', (select count(*)::text from api.my_consents()), true);
  raise notice 'ok: consents default off, change, keep check-in location required';
end $$;
reset role;
do $$ begin
  if (select count(*) from core.consents where account_id = 'a1111111-0000-4000-8000-0000000000f1' and purpose = 'marketing') <> 2 then
    raise exception 'FAIL: consent history has % rows', (select count(*) from core.consents where account_id = 'a1111111-0000-4000-8000-0000000000f1'); end if;
  raise notice 'ok: consent history keeps each change, and only changes';
end $$;
set local role authenticated;

-- ---- download my data: one open request
do $$ declare a uuid; b uuid; begin
  a := api.request_export();
  b := api.request_export();
  if a <> b then raise exception 'FAIL: second open export'; end if;
  if (select state from api.my_export()) <> 'requested' then raise exception 'FAIL: export state'; end if;
  perform api.cancel_export();
  if exists (select 1 from api.my_export()) then raise exception 'FAIL: cancelled export still open'; end if;
  if api.request_export() = a then raise exception 'FAIL: new request reused the cancelled one'; end if;
  raise notice 'ok: one open data export at a time, cancel, ask again';
end $$;

-- ---- pause hides you; coming back restores
do $$ declare n int; begin
  perform api.pause_account();
  if (api.me()->>'state') <> 'paused' then raise exception 'FAIL: not paused'; end if;
  perform set_config('hop.paused', 'yes', true);
  if exists (select 1 from api.my_session()) then raise exception 'FAIL: trip still live while paused'; end if;
  perform set_config('request.jwt.claims', '{"sub":"b2222222-0000-4000-8000-0000000000f2","role":"authenticated"}', true);
  perform set_config('request.jwt.claim.sub', 'b2222222-0000-4000-8000-0000000000f2', true);
  select count(*) into n from api.chats() where first_name = 'Una';
  if n <> 0 then raise exception 'FAIL: paused account in chats'; end if;
  perform set_config('request.jwt.claims', '{"sub":"a1111111-0000-4000-8000-0000000000f1","role":"authenticated"}', true);
  perform set_config('request.jwt.claim.sub', 'a1111111-0000-4000-8000-0000000000f1', true);
  perform api.resume_account();
  if (api.me()->>'state') <> 'active' then raise exception 'FAIL: not resumed'; end if;
  raise notice 'ok: pause ends the trip and hides you; resume brings the account back';
end $$;
reset role;
do $$ begin
  if (select state from social.meetups where id = 'e1000000-0000-4000-8000-0000000000f1') <> 'cancelled' then raise exception 'FAIL: pause left the meetup'; end if;
  if not exists (select 1 from social.messages where match_id = 'e0000000-0000-4000-8000-0000000000f1' and kind = 'meetup_card'
                 and payload->>'event' = 'cancelled') then raise exception 'FAIL: no cancelled card in the chat'; end if;
  raise notice 'ok: pausing cancels your open meetups and tells the other person in the chat';
  -- a fresh one for the deletion step
  insert into social.meetups (id, match_id, venue_id, starts_at, ends_by, proposed_by, state)
  values ('e1000000-0000-4000-8000-0000000000f2','e0000000-0000-4000-8000-0000000000f1','d0000000-0000-0000-0000-0000000000f1',
          now() + interval '20 minutes', now() + interval '80 minutes', 'b2222222-0000-4000-8000-0000000000f2', 'confirmed');
  -- resuming leaves the trip ended; check in again for the rest
  insert into trip.sessions (account_id, airport_id, terminal_id, zone_id, side, pax_area, live_intents, verified_at, free_until, hard_expires_at)
  values ('a1111111-0000-4000-8000-0000000000f1','a0000000-0000-0000-0000-0000000000ff','b0000000-0000-0000-0000-0000000000ff',
          'c0000000-0000-0000-0000-0000000000f1','airside','domestic','{dating}', now(), now() + interval '2 hours', now() + interval '3 hours');
end $$;
set local role authenticated;

-- ---- delete
do $$ declare r record; begin
  begin perform api.request_deletion('nope'); raise exception 'FAIL: bad reason accepted';
  exception when others then if sqlerrm <> 'bad_reason' then raise; end if; end;
  perform api.request_deletion('met_someone', 'Thanks!');
  select * into r from api.closed_account();
  if r.erase_by <> (now() + interval '30 days')::date then raise exception 'FAIL: erase date'; end if;
  if r.reports_kept_until <> (now() + interval '180 days')::date then raise exception 'FAIL: report retention %', r.reports_kept_until; end if;
  if (api.me()->>'state') <> 'deleting' then raise exception 'FAIL: not closed'; end if;
  begin perform api.my_settings(); raise exception 'FAIL: closed account still reads settings';
  exception when others then if sqlerrm <> 'account_not_active' then raise; end if; end;
  begin perform api.resume_account(); raise exception 'FAIL: closed account resumed';
  exception when others then if sqlerrm <> 'account_not_active' then raise; end if; end;
  raise notice 'ok: deletion closes the account at once and it can''t be used';
end $$;

reset role;
do $$ declare n int; begin
  if (select state from social.meetups where id = 'e1000000-0000-4000-8000-0000000000f2') <> 'cancelled' then raise exception 'FAIL: meetup not cancelled'; end if;
  if exists (select 1 from ops.data_requests where account_id = 'a1111111-0000-4000-8000-0000000000f1' and kind = 'export' and state = 'requested') then
    raise exception 'FAIL: export still open after deletion'; end if;
  begin perform core.erase_closed_accounts(); raise exception 'FAIL: erased without an archive key';
  exception when others then if sqlerrm <> 'archive_key_missing' then raise; end if; end;
  perform set_config('app.archive_key', 'test-only-key', true);
  if core.erase_closed_accounts() <> 0 then raise exception 'FAIL: erased too early'; end if;
  update core.accounts set deletion_requested_at = now() - interval '31 days' where id = 'a1111111-0000-4000-8000-0000000000f1';
  n := core.erase_closed_accounts();
  if n <> 1 or exists (select 1 from core.accounts where id = 'a1111111-0000-4000-8000-0000000000f1') then raise exception 'FAIL: not erased'; end if;
  if exists (select 1 from core.profiles where account_id = 'a1111111-0000-4000-8000-0000000000f1') then raise exception 'FAIL: profile left'; end if;
  if not exists (select 1 from safety.reports where id = 'e2000000-0000-4000-8000-0000000000f1' and reported_id is null) then raise exception 'FAIL: report lost'; end if;
  if not exists (select 1 from ops.outbox where dedupe_key = 'erase:a1111111-0000-4000-8000-0000000000f1') then raise exception 'FAIL: photos not queued'; end if;
  if (select (extensions.pgp_sym_decrypt(details_enc, 'test-only-key')::jsonb)->>'first_name' from safety.registration_archive
      where account_ref = 'a1111111-0000-4000-8000-0000000000f1') is distinct from 'Una' then raise exception 'FAIL: sign-up record not archived'; end if;
  raise notice 'ok: after 30 days the account is erased, its sign-up record archived encrypted, photos queued, the report kept';
end $$;

do $$ begin
  set local role authenticated;
  perform core.erase_closed_accounts();
  raise exception 'FAIL: client ran the erase job';
exception when insufficient_privilege then raise notice 'ok: the erase job is closed to clients';
end $$;

rollback;
