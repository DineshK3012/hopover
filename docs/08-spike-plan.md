# Hopover · 08 · Phase 1 technical spike plan

Status: plan v1 · 15 Dec 2026 · covers weeks 3–5 of the delivery plan (07 §5).
Goal: prove or kill the riskiest technical assumptions **before** we build the production foundation. Spike code is throwaway; what we keep are measurements, decisions and test fixtures.

## 1. What the spike must answer
| # | Risk | Question | Pass threshold | If it fails |
|---|---|---|---|---|
| R1 | Boarding-pass scanning | Can the app read real boarding passes (paper, airline app, PDF) on mid-range phones? | ≥ 95 % of 40 test passes decoded live in ≤ 2 s; ≥ 80 % from a photo/screenshot; parser correct on 100 % of decoded ones | Paid SDK (Scanbot/Dynamsoft) trial; or manual entry first with scan as v1.1 |
| R2 | Location inside T3 | Is phone GPS good enough to confirm "inside T3" and guess the zone? | Geofence pass ≥ 95 % of fixes airside; median accuracy ≤ 50 m; zone guess right ≥ 70 % (user confirms anyway); time to fix ≤ 10 s | Widen geofence + accuracy rule; zone always manual; consider Wi-Fi SSID hint (later) |
| R3 | Spoofing | Can we detect fake GPS and non-genuine apps? | Mock-location detected on 100 % of Android tests with common spoofing apps; Play Integrity / App Attest verdicts verified server-side | Lower trust score + require boarding-pass scan for discovery |
| R4 | Selfie liveness on Expo | Can AWS Rekognition Face Liveness run inside our Expo app on both platforms? | Works in a dev build on iOS + Android; ≤ 15 s; ≥ 90 % pass rate for real users in good light; spoof photo/video rejected | Vendor with an official React Native SDK (HyperVerge or Persona) — compare cost |
| R5 | Realtime chat | Does Supabase Broadcast on private channels + RLS deliver chat fast and safely? | p95 send-to-receive ≤ 500 ms on 4G, ≤ 1 s on airport Wi-Fi; no message lost across 50 forced disconnects; a third account can't join or read | Polling fallback only for pilot; plan self-hosted WebSocket earlier |
| R6 | Push on Indian Android phones | Do match/message pushes arrive on Xiaomi, Oppo, Vivo, Samsung with battery savers on? | ≥ 95 % delivered within 30 s with app in background; ≥ 80 % after 1 h idle | In-app "allow background" guide per OEM; rely on in-app inbox; SMS for safety check-ins only |
| R7 | Flight data | Does AeroDataBox give usable departure times/terminals for DEL? | Correct terminal + scheduled departure for ≥ 95 % of 100 sampled DEL departures; latency ≤ 1 s cached | FlightAware AeroAPI trial; or user-entered times only |
| R8 | Partner redeem | Can a cheap counter phone scan the rotating code in a browser fast enough? | Scan + confirm ≤ 15 s; works on a ₹10 k Android in Chrome; offline staff-PIN path works | Code entry only (no camera); later native partner app |
| R9 | SMS OTP in India | Does OTP via MSG91 through Supabase's Send-SMS hook arrive fast? | ≥ 98 % delivered ≤ 20 s across Jio, Airtel, Vi | WhatsApp OTP as the second channel; Twilio Verify |

## 2. Scope
**In:** a throwaway Expo dev-build app ("spike app") with 6 test screens, a Supabase dev project with a trimmed schema (accounts, sessions, matches, messages, vouchers), 4 Edge Functions, a one-page Redeem web page, scripts to log measurements.
**Out:** design polish, onboarding, discovery ranking, admin console, payments, anything that needs production data.

## 3. Spike app screens (all logging to a `spike_events` table)
| Screen | Tests | Logs |
|---|---|---|
| Scan | VisionCamera code scanner (PDF417, Aztec, QR) live; photo import via ML Kit (Android) / Vision (iOS) native module; `packages/bcbp` parser | format, decode ms, success, parsed fields (no PNR stored) |
| Locate | foreground fix (high accuracy) every 10 s while open; Play Integrity / App Attest token; mock flag | accuracy m, geofence result, zone guess vs tester's true zone, time to fix, integrity verdict |
| Selfie | Face Liveness native module (Amplify iOS/Android liveness components wrapped as an Expo module) | duration, result, confidence, device |
| Chat | two test accounts, Broadcast private channel + RPC send + fetch-since | send/receive timestamps, gaps after reconnect |
| Push | register Expo token; server sends pings on a schedule | sent/received times, OEM, battery mode |
| Flight | AeroDataBox lookup by flight + date | response time, terminal, scheduled time vs board |

## 4. Week-by-week plan (2 engineers: A = mobile, B = backend)
| Week | A · mobile | B · backend | Exit at end of week |
|---|---|---|---|
| 1 (wk 3) | Expo dev build on iOS + Android (EAS); Scan screen with VisionCamera; start photo-import module; Locate screen | Supabase dev project (Mumbai); trimmed schema from 0001/0002; DEL T3 geofence + 4 zone polygons drawn from public maps; `checkin` Edge Function with integrity verification; `spike_events` logging | Scanning works on 3 test passes; check-in works in a fake geofence at the office |
| 2 (wk 4) | Selfie module (Amplify liveness wrap); Chat + Push screens; disconnection test harness | Broadcast private channels + RLS policies; `send_message`/`messages_since`; push sender + receipt checker; AeroDataBox lookup with cache; MSG91 Send-SMS hook; Redeem web page with rotating code (TOTP 30 s) | All six screens working on 6 lab devices; chat + push measured on office Wi-Fi/4G |
| 3 (wk 5) | **Field day at DEL T3** (see §5); fix-and-retest | Load test: 200 simulated chat pairs (k6) + 2 k Realtime connections; RLS attack tests (third account, blocked pair); analyse field data | Spike report + go/no-go per risk (§8) |

## 5. Field test at Delhi T3 (week 5, two sessions: weekday peak 07:00–10:00 and evening 18:00–21:00)
- **People:** 3–4 testers who are genuinely flying from T3 domestic that day (airside needs a valid boarding pass; do not attempt entry without one). One stays landside to test before-security behaviour.
- **Permission:** tell DIAL / terminal management in advance that testers will use phones normally; no filming of staff or other passengers, no photos of security areas.
- **Route:** walk each zone A–D; at 10 marked spots per zone record the tester's true zone and let the app log 3 fixes. Repeat on Wi-Fi on and off.
- **Also test:** chat between two testers in different zones; push with phones locked in pocket for 20 min; Redeem flow at one friendly café with a dummy offer (no real discount, staff consent); scan everybody's real boarding pass (data stays on the phone; only success/timing logged).
- **Safety and privacy:** testers' own data only; no other travellers are recorded; delete raw logs with coordinates after analysis (keep aggregates).

## 6. Test device matrix (India-weighted)
| Device | OS | Why |
|---|---|---|
| iPhone 12 or 13 | iOS 17/18 | older-iPhone baseline |
| iPhone 15/16 | current iOS | current iPhone |
| Samsung Galaxy A-series (A15/A25) | Android 14/15 | best-selling mid-range |
| Xiaomi Redmi Note | HyperOS | aggressive battery killer (push) |
| Vivo or Oppo budget | Funtouch / ColorOS | aggressive battery killer (push) |
| Google Pixel 7/8 | Android 15/16 | reference Android |
| Budget Android ~₹10 k | Android 13+ | partner counter device (Redeem page) |

## 7. Boarding-pass test set (R1)
40 passes: 6+ Indian carriers and 4+ foreign carriers; paper, airline app (screen, incl. dark mode and low brightness), PDF/email screenshot, Apple/Google Wallet; plus synthetic BCBP strings for multi-leg, missing fields and malformed data. Real passes come only from testers' own trips and are never stored — the fixture set uses synthetic strings generated to the BCBP format.

## 8. Exit report (end of week 5)
For each risk R1–R9: measured result vs threshold, decision (**go / go with fallback / no-go**), cost impact, and changes to the design docs. The report also updates ADR-008 (scanner), ADR-012 (liveness), session freshness (20 min) and accuracy (150 m) thresholds, the zone model for DEL T3, and the vendor shortlist. Founder signs off before Phase 2 starts.

## 9. What you need to set up before day 1 (owner: founder)
| Item | Why | Lead time |
|---|---|---|
| Apple Developer Program (organisation) | iOS dev builds, App Attest, TestFlight | 1–2 weeks (D-U-N-S) |
| Google Play Console | Play Integrity API, internal testing | 2–3 days |
| Expo / EAS account (Starter) | cloud builds for both platforms | same day |
| Supabase organisation + dev project in Mumbai | backend | same day |
| AWS account (ap-south-1) | Face Liveness, Rekognition | same day; raise limits if needed |
| MSG91 account + **start DLT registration** (entity, header, OTP template) | Indian SMS needs DLT; start now even if the spike falls back | 1–3 weeks |
| AeroDataBox API key (basic tier) | flight lookup | same day |
| 6–7 test phones (or a device lab) | matrix §6 | — |
| Testers flying from T3 in week 5 | field day | book early |
| One friendly café manager | Redeem test with consent | — |

Accounts and payments are set up by the founder; once they exist, the engineers wire them up.

## 10. Budget (approximate)
Apple US$99/yr · Google US$25 once · EAS Starter US$19/mo · Supabase Pro US$25/mo · AWS liveness ~US$0.015/check (~US$5 for the spike) · AeroDataBox ~US$19/mo · MSG91 + DLT a few thousand ₹ · test devices if not owned ~₹90–120 k · testers' travel is the biggest variable (piggy-back on real trips).

## 11. Spike code layout (inside the future monorepo)
```
hopover/
├─ spikes/mobile/          Expo dev-build app with the six test screens
├─ spikes/redeem-web/      one-page Redeem test (Next.js or plain HTML)
├─ packages/bcbp/          parser + synthetic fixtures (kept after the spike)
├─ packages/domain/        voucher TOTP + label rules (kept)
├─ supabase/               trimmed migrations + 4 functions: checkin, flight-lookup, push-ping, sms-hook
└─ spikes/analysis/        notebooks/scripts for field data → report
```
Kept after the spike: `packages/bcbp`, `packages/domain`, the geofence/zone data for DEL T3, test fixtures, the device matrix and measurements. Everything under `spikes/` is deleted once Phase 2 starts.
