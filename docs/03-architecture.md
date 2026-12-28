# Hopover · 03 · Architecture and tech stack

## 1. Decision summary
**A modular monolith on Supabase (Postgres 17 + PostGIS, Mumbai), an Expo React Native app, and three Next.js web apps on Vercel.** Business rules live in tested SQL functions and a shared TypeScript `domain` package; anything that needs a secret, a vendor or CPU runs in Edge Functions or one small container worker. Realtime is a hint channel; the database is the truth. This fits a 2–5 person TypeScript team, a single pilot airport, Indian data residency, and scales to ~50 k DAU before any re-platforming.

## 2. System context (C4 level 1)
```
 Traveller (iOS/Android app) ──HTTPS/WSS──▶ ┌────────────────────┐ ◀── Partner staff/owner (Partner portal, web)
 Trusted contact (web link) ───HTTPS────▶   │      HOPOVER       │ ◀── Hopover staff (Admin console, web)
                                            └─────────┬──────────┘
          SMS OTP (MSG91/DLT) · Apple/Google sign-in · Liveness (AWS Rekognition) · Image moderation + CSAM hash
          Flight schedules (AeroDataBox) · Push (Expo → APNs/FCM) · Email (SES/Resend) · Affiliate networks
          Airport operator data (DIAL, later) · Payments (Razorpay Route, phase 2) · Sentry · PostHog
```

## 3. Containers (C4 level 2)
| Container | Tech | Responsibility |
|---|---|---|
| Traveller app | Expo SDK (React Native, TypeScript), Expo Router, TanStack Query, Reanimated, VisionCamera code scanner, SecureStore, expo-notifications | All traveller screens; on-device BCBP decode; offline queue for chat and vouchers |
| Partner portal + Redeem PWA | Next.js App Router, shadcn/ui, Tailwind, camera QR via BarcodeDetector/zxing | Onboarding/KYC, outlets, offers, staff, redeem, history, invoices, analytics |
| Admin console | Next.js, shadcn/ui, staff SSO + MFA | Moderation, support, airports/zones/venues, partners/offers review, finance, flags |
| Public web | Next.js (static + edge) | Marketing, legal pages, `/m/<token>` meetup share page, partner sign-up, CSAE/child-safety page |
| API (data) | Supabase PostgREST → `api.*` security-definer functions | All single-transaction operations (discover, like, message, meetup, block, redeem) |
| API (edge) | Supabase Edge Functions (Deno, TypeScript) | check-in (attestation), flight lookup, media upload/processing orchestration, liveness, share links, webhooks, push worker, exports, deletion saga, invoices |
| Media worker | Small container (Cloud Run or Fly, Node + sharp) | EXIF strip, resize, face check, moderation + hash calls (Edge has no image libs and a 2 s CPU limit) |
| Database | Postgres 17 + PostGIS + pgmq + pg_cron (Supabase Pro, Mumbai) | Source of truth; 8 private schemas; outbox; queues |
| Realtime | Supabase Realtime Broadcast, private channels | Nudges: new message, typing, match, meetup update, voucher redeemed |
| Object storage | Supabase Storage (private buckets, signed URLs, image transforms) | Profile photos, data exports, partner assets |
| Auth | Supabase Auth (phone OTP via Send-SMS hook to MSG91; Apple; Google); separate realm for partners; SSO for staff | Identities and sessions |
| Observability | Sentry (app + web + functions), structured logs with redaction, PostHog EU (consented analytics, flags) | Errors, traces, product metrics |

## 4. Key flows
### 4.1 Check-in (FR-02)
1. App requests foreground location (high accuracy) and an App Attest / Play Integrity token.
2. `POST /functions/v1/checkin {lat,lng,accuracy,zone,free_until,intents,attestation}`.
3. Edge verifies attestation, mock-location flag, accuracy ≤ 150 m, timestamp ≤ 30 s, rate limit.
4. Edge calls `api.check_in` → PostGIS `ST_DWithin(terminal.geofence, point, accuracy)`; zone must belong to that terminal; free window 10 min–6 h.
5. Session row written (no coordinates); old session ended; audit row. App shows Trip pass.
6. Re-verify on every foreground (`refresh_session`); discovery ignores sessions not verified in the last 20 min.

### 4.2 Discover → like → match
1. `api.discover('dating')` reads the covering index for this terminal/side/area; filters blocks, swipes, matches, preferences; scores; returns ≤ 30 safe cards.
2. `api.send_like(...)` locks the pair, rechecks both live sessions, block, caps; inserts the like; if a pending like exists the other way, creates one match + two read cursors + outbox `push.match` in the same transaction.
3. Push worker drains outbox → rechecks block → Expo push with generic text; Broadcast `user:<id>` `match.new` → app opens the Match screen.

### 4.3 Chat
`api.send_message` (pair lock, member + block check, idempotent client id, seq = last_seq + 1) → commit → Broadcast `match:<id> {seq}` → the other app calls `messages_since(seq-1)`. Offline: queued with client id; replay is safe. Missed nudges: 15 s poll while open, and fetch on reconnect.

### 4.4 Meetup → voucher → redemption
1. `meetup_options` lists open, public venues in the pair's area that fit before the earlier boarding; partner venues show an "Offer" chip (rank boost capped, labelled).
2. Propose → accept (version check, time recheck) → meetup confirmed, share token minted, safety check-in scheduled for +30 min; if a live meetup offer exists, a pair voucher is issued (window: start − 15 min … start + 60 min).
3. At the counter: the app shows a rotating code (HMAC(voucher secret, 30 s step)); staff scan or type it in the Redeem PWA; the server verifies the step (±1) and calls `api.redeem_voucher` (staff scoped to the venue; one redemption; bill → discount; fee → ledger). Both phones get `voucher.redeemed`. Staff apply the "HOPOVER" discount on their till.
4. Month-end cron closes the period → invoice per partner (commission + 18 % GST) → email + portal; disputes within 7 days.

### 4.5 Report / block
Block = one transaction: block row, match → blocked, open meetups cancelled, pending likes withdrawn, vouchers voided, audit. Report = evidence snapshot (message seqs + profile version), priority, case with SLA, optional auto-hide; moderators act from the admin console; outcome notice to the reporter without names.

### 4.6 Session end
Cron every minute: sessions past free_until / hard cap / stale → `expired`; pending likes expire; "Leaving soon" pushes at −10 min; Broadcast `session.expiring`. Chats persist.

## 5. Tech stack (final)
| Layer | Choice | Why | Exit path |
|---|---|---|---|
| Mobile | Expo + React Native + TS, Expo Router, EAS Build/Update | One codebase for iOS + Android, OTA fixes, native modules via config plugins | Bare RN; native modules stay |
| State/data | TanStack Query + small Zustand store for UI | Server cache, retries, offline mutations | — |
| Barcode | react-native-vision-camera code scanner (PDF417, Aztec, QR) + own BCBP parser | On-device, private, free | Paid SDK (Scanbot/Dynamsoft) if accuracy is poor |
| Liveness | AWS Rekognition Face Liveness (Mumbai) + CompareFaces; age estimate vendor | Cheap, India region; compares the selfie with profile photos, keeps no face data | HyperVerge / Persona |
| Backend | Supabase: Postgres 17, PostGIS, PostgREST, Auth, Storage, Realtime, Edge Functions, pgmq, pg_cron | All primitives in one managed service, RLS, India region | Same Postgres on AWS RDS + NestJS/Fastify API; Realtime → self-hosted WS + Redis presence |
| Media | Container worker (Node + sharp) on Cloud Run/Fly | Edge has 2 s CPU, no image libs | — |
| Web apps | Next.js on Vercel, shadcn/ui | Fast admin/partner UIs, server actions with server-only secrets | — |
| SMS | MSG91 (DLT) via Supabase Send-SMS hook; Twilio Verify for non-India | Cost, compliance | — |
| Moderation | AWS Rekognition DetectModerationLabels; CSAM hashing (PhotoDNA or Thorn Safer / Hive) | Same AWS account; legal duty | Hive |
| Flight data | AeroDataBox (cached per flight/day) | Cheap, commercial use | FlightAware AeroAPI |
| Push | Expo Push Service on our APNs/FCM keys | Free, 600/s | Direct FCM/APNs |
| Email | Amazon SES (ap-south-1) or Resend | Transactional only | — |
| Observability | Sentry; PostHog EU (consent-gated); Supabase logs → log drain | — | — |
| IaC | Terraform (Supabase, Vercel, DNS, Sentry providers) | Reproducible envs | — |
| Payments (phase 2) | Razorpay Route / Cashfree Easy Split; Stripe Connect abroad | Split settlement with holds | — |

## 6. Capacity sanity check (pilot → year 1)
- DEL T3 peak (assumption to validate with DIAL data): ~2,000 departing passengers an hour; if 5 % use the app → ~100 live sessions per area at peak. Discovery scans tens to hundreds of rows per query on an index: sub-10 ms.
- Year-1 target 10 k concurrent → Realtime Pro limit is 10 k connections (can be raised; plan the self-hosted WS exit before this).
- Messages: 300 msg/s peak → ~26 M rows/day worst case; partition messages by hash before 100 M rows.
- Hot paths are per-terminal, so a future split by region/airport is natural (Tinder's geoshard idea at airport granularity).

## 7. Scale evolution
| Stage | Trigger | Change |
|---|---|---|
| A · Pilot | 1 airport | everything above, one Supabase project |
| B · India | > 5 airports or > 3 k concurrent | compute upgrade, read replica for admin/analytics, Redis (Upstash) for rate limits and presence, message partitioning |
| C · Heavy | > 10 k concurrent WS or Edge limits hit | move chat transport to a self-hosted WebSocket gateway (Node/uWebSockets or Elixir/Phoenix) + Redis presence map + per-node pub/sub (Grindr/Slack pattern); keep Postgres as store |
| D · Global | EU / Middle East airports | one data plane per region (IN, EU, ME), thin global account directory, airport → region routing; GDPR DPIA |

## 8. Architecture decision records (ADRs)
| ADR | Decision | Status |
|---|---|---|
| 001 | Modular monolith on Supabase, not microservices | accepted |
| 002 | Clients call only `api` RPCs; no direct table access | accepted |
| 003 | Realtime is a nudge; DB is the source of truth | accepted |
| 004 | Coordinates never stored; zone + accuracy only | accepted |
| 005 | Dating and Networking as separate profiles and pools | accepted |
| 006 | Domestic and international airside are separate pools | accepted |
| 007 | Voucher model "discount-only, venue collects" for pilot | proposed (needs CA/legal) |
| 008 | On-device barcode decode; no OCR in the cloud | accepted |
| 009 | Partners in a separate auth realm; aggregate-only analytics (k ≥ 10) | accepted |
| 010 | Media worker as a container, not Edge | accepted |
| 011 | Text-only chat at launch | proposed |
| 012 | Expo native modules for liveness and scanner (spike first) | proposed |
