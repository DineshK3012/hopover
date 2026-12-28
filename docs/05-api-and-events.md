# Hopover · 05 · API, realtime and events

## 1. Interface styles
| Caller | Style | Auth | Where it runs |
|---|---|---|---|
| Mobile app → simple reads/writes | Postgres RPC via PostgREST (`/rest/v1/rpc/<fn>`) in schema `api` | Supabase JWT (user) | Supabase |
| Mobile app → work needing secrets / vendors | HTTPS Edge Functions (`/functions/v1/<name>`) | Supabase JWT + app attestation header | Supabase Edge (Deno) |
| Mobile app ← live updates | Realtime **Broadcast** on private channels (nudge pattern) | JWT, channel RLS | Supabase Realtime |
| Partner portal / Admin console | Next.js server actions & route handlers → service role, scoped per call | Separate auth realm (partner) / SSO+MFA (staff) | Vercel |
| Vendors → us | Signed webhooks into Edge Functions | HMAC signature + replay window | Supabase Edge |
| Workers | pgmq consumers on cron (every 5–10 s) | service role | Supabase Edge / worker |

Rule: **RPC for anything that is one transaction on our own data; Edge Function when it needs a secret, a vendor, or CPU.** Every mutating call takes an idempotency key.

## 2. Mobile API catalogue (v1)
| Area | Call | Type | Notes |
|---|---|---|---|
| Auth | `auth.signInWithOtp / verifyOtp`, Apple, Google | Supabase Auth | phone OTP via SMS hook (DLT templates); rate-limited |
| Onboarding | `api.upsert_account(birth_date, locale)` | RPC | age gate; under-18 writes ban hash |
|  | `api.upsert_profile(intent, fields…)` | RPC | per intent, bumps version |
|  | `media-upload-url` → PUT to Storage → `media-process` | Edge | signed upload URL, EXIF strip, face + nudity + CSAM hash checks, then `approved` |
|  | `api.set_prompts(intent, items[])` | RPC | catalogue ids + answers |
|  | `verify-selfie/start`, `verify-selfie/complete` | Edge | vendor liveness session; stores pass/fail only |
|  | `verify-work-email/send`, `/confirm` | Edge | 6-digit code, free-mail blocklist |
|  | `api.accept_house_rules(version)`, `api.set_consent(purpose, granted)` | RPC | append-only history |
| Trip | `checkin` (lat, lng, accuracy, zone, free_until, intents, attestation) | Edge → `api.check_in` | integrity + mock-location check, then RPC; coordinates dropped |
|  | `flight-lookup(airline, number, date)` | Edge | schedule API, cached per flight/day; returns departs/boarding estimate only to caller |
|  | `api.save_travel_private(...)` | RPC | private table; derives same-flight token server-side if consented |
|  | `api.refresh_session(lat,lng,acc)` / `api.change_zone` / `api.hide(bool)` / `api.end_trip()` | Edge/RPC | freshness and zone hints |
|  | `api.trip_pass()` | RPC | own session summary |
| Discovery | `api.discover(intent, limit)` | RPC | safe projection, max 30, never sorted by distance |
|  | `api.profile_card(profile_id)` | RPC | full public profile only if the viewer could discover it now or is matched |
|  | `api.pass(profile_id)` | RPC | |
| Likes | `api.send_like(to, kind, item, item_version, note, purpose, idem)` | RPC | returns match id when mutual |
|  | `api.likes_inbox(intent)` / `api.likes_sent(intent)` | RPC | notes hidden for dating until mutual |
| Chat | `api.chats()` | RPC | list with unread, last message, session state |
|  | `api.send_message(match, client_id, kind, body, payload)` | RPC | then broadcast nudge |
|  | `api.messages_since(match, after_seq)` / `api.mark_read(match, seq)` | RPC | |
|  | `api.unmatch(match)` / `api.exchange_contact(match, share)` | RPC | |
| Meetups | `api.meetup_options(match)` | RPC | venues open now, reachable, ending before boarding; offer chips |
|  | `api.propose_meetup(match, venue, starts_at)` / `api.accept_meetup(id, version)` / `api.cancel_meetup(id)` | RPC | accept may return a voucher |
|  | `api.meetup_checkin(id, outcome, rating, note)` | RPC | `unsafe` opens a priority case |
| Vouchers | `api.my_vouchers()` / `api.claim_offer(offer)` | RPC | rotating QR seed returned once as a per-device derived key |
| Safety | `api.block(profile)` / `api.unblock(account_ref)` / `api.report(...)` | RPC | report snapshots evidence; `images_of_me` hides the photos in the same transaction |
|  | `share-meetup(meetup)` | Edge | returns link `hopover.app/m/<token>` |
|  | `emergency-share/start|stop` | Edge | time-boxed live share (D3) |
| Notifications | `api.register_device(platform, token)` / `api.notifications()` / `api.mark_notifications_read()` | RPC | |
| Privacy | `api.request_export()` / `api.pause_account()` / `api.request_deletion(reason)` | RPC | outbox jobs. The web page `hopover.example/delete` uses the same call after a phone or email code; `reason` is `web`. It always answers "if that number or email has an account, a code is on its way", sends a code only to existing accounts, and its sign-in lasts 10 minutes and can only delete |

Error contract: Postgres exceptions map to `{ code: 'no_live_session' | 'not_available' | 'chat_closed' | 'daily_like_cap' | ... }`; the app has copy for each.

## 3. Realtime: the nudge pattern
Messages are written by RPC first; Realtime only carries small hints, and the app re-fetches from the database. Lost hints cost latency, never data.

| Channel (private) | Members | Events |
|---|---|---|
| `user:<account_id>` | that user (all devices) | `like.new`, `match.new`, `meetup.updated`, `voucher.redeemed`, `session.expiring`, `safety.notice` |
| `match:<match_id>` | the two members | `msg {seq}`, `typing`, `read {seq}` |
| `terminal:<terminal_id>:<intent>` | not used for people (privacy); counts only → `count.changed` every 60 s | |
| `partner:<venue_id>` | partner staff on that venue | `voucher.redeemed`, `offer.updated` |

Authorization: `realtime.messages` RLS policies check `topic` against match membership / own id. Fallback: app polls `messages_since` every 15 s while a chat is open and on reconnect.

## 4. Domain events (outbox topics)
| Topic | Produced by | Consumers |
|---|---|---|
| `push.like`, `push.match`, `push.message`, `push.meetup_confirmed`, `push.voucher_redeemed` | RPCs | push worker (rechecks block/consent, generic lock-screen copy, Expo push → APNs/FCM, receipts) |
| `safety.checkin` (delayed `at`) | accept_meetup | scheduler → push "How did it go?" |
| `session.expiring` / `session.expired` | cron every minute | push + broadcast; likes expire |
| `media.uploaded` | upload | media worker (EXIF, resize, classifier, hash match) |
| `report.created` | api.report | case router (priority, auto-hide on under-18/unsafe threshold; pages the person on call for P0) |
| `export.requested` / `deletion.requested` | privacy RPCs | export builder (zip to private bucket, signed link email) / deletion saga |
| `redemption.created` / `redemption.voided` | partner portal | ledger poster, partner analytics |
| `referral.postback` | webhook | conversion upsert, ledger when `confirmed` |
| `invoice.period_closed` | monthly cron | invoice generator (GST), email to partner |

Each event: stable `dedupe_key`, `attempts`, exponential backoff, dead-letter after 8 tries, audited replay from admin.

## 5. Partner portal API (server-side, Next.js)
| Route | Role | Does |
|---|---|---|
| `POST /api/redeem` | cashier+ | verify rotating-QR HMAC (30 s step, ±1 step) or code → `api.redeem_voucher` |
| `POST /api/redeem/:id/void` | manager+ | within 10 min, reason required, ledger reversal |
| `GET /api/redemptions?venue&from&to` | manager+ | list, no traveller identity |
| `CRUD /api/offers` | owner/manager | draft → submit for review |
| `GET /api/analytics` | owner/manager | aggregates with min cohort 10 |
| `GET /api/invoices` | owner | PDFs, GST |
| `CRUD /api/staff` | owner | invite cashiers, scope to venues |

## 6. Vendor webhooks in
| Source | Endpoint | Verify |
|---|---|---|
| Liveness vendor | `/functions/v1/wh-liveness` | vendor signature |
| SMS provider DLRs | `/functions/v1/wh-sms` | shared secret |
| Affiliate network | `/functions/v1/wh-referral` | HMAC + click id lookup |
| Expo push receipts | pulled by worker | — |
| Payments (phase 2) | `/functions/v1/wh-payments` | Razorpay signature |

## 7. Versioning
- RPC names are versioned by suffix when breaking (`api.discover_v2`); old version kept until min app version passes.
- App sends `x-app-version`; server can force update (`min_supported_version` flag).
- Contracts (request/response) defined once in `packages/contracts` with Zod and generated DB types.
