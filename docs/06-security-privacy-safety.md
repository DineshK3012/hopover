# Hopover · 06 · Security, privacy and safety design

## 1. Threat model (STRIDE, top risks)
| # | Threat | Example | Control |
|---|---|---|---|
| T1 | Location inference (trilateration) | Fake accounts sort decks by distance to locate someone | No coordinates/distances ever leave the server; zone labels only; deck never distance-sorted; walk times are to venues, not people |
| T2 | Location spoofing | Mock GPS to appear in T3 from home | Play Integrity / App Attest token, mock-location flag on Android, accuracy and speed sanity, one session per account, re-verify on foreground, report "not here" |
| T3 | Profile scraping | Enumerate all profiles via API | No table access; discover() capped at 30/req, rate-limited, only live terminal; profile_card only for currently discoverable or matched |
| T4 | Stalking after a block | Blocked user makes a new account | phone/device/oauth hashes in ban_list; block is silent. No face matching: we keep no face data |
| T5 | Minors on the platform | 16-year-old lies about age | DOB gate + liveness with age estimate, "under 18" report priority auto-hide, permanent closure, no re-entry with new DOB |
| T6 | Scams / spam | Romance or crypto scams, selling | Like caps, link/phone caution in first messages, text classifier, new-account limits, device reputation |
| T7 | Harassment | Abusive messages | Report with evidence snapshot, "Are you sure?" nudge, mute/unmatch/block in 2 taps |
| T8 | Voucher fraud | Staff redeem without customers, screenshots shared | Rotating QR (30 s), bound to pair + venue + window, one redemption, anomaly alerts, void window |
| T9 | Partner data leak | Partner exports traveller list | Partners never get identities; aggregates with k≥10 |
| T10 | Account takeover | SIM swap | OTP + device binding, biometric unlock, new-device alerts, sensitive actions re-auth |
| T11 | Insider abuse | Staff reads chats | No chat access without a case; case-scoped evidence only; all reads audited; MFA; least privilege |
| T12 | SMS pumping fraud | Bots trigger OTP to premium numbers | Per-IP/device/prefix limits, CAPTCHA-less challenge via attestation, provider fraud guard, spend alerts |

## 2. Authentication and authorization
- Travellers: Supabase Auth (phone OTP primary; Apple, Google linked). Refresh token in SecureStore/Keystore; biometric gate for app unlock.
- Partners: separate Supabase project or separate auth instance for the partner portal (keeps partner identities apart from travellers); roles owner/manager/cashier, venue-scoped.
- Staff: Google Workspace SSO (OIDC) + hardware-key MFA; roles in `ops.staff`; JIT elevation for admin actions; every action `ops.audit_events` with reason.
- Database: deny-by-default; clients only `execute` on `api.*` security-definer functions with `search_path = ''` and explicit caller checks; pgTAP tests for every function and every Realtime channel policy.

## 3. Data protection
- TLS everywhere; encryption at rest (managed); Storage private buckets, signed URLs (≤ 1 h), image transforms on the fly.
- Phone number lives only in auth; other tables use HMAC hashes with a server pepper (in Vault).
- Same-flight token = HMAC(key, airline|flight|date|origin), key in Vault, rotated per quarter.
- Logs and traces: redaction middleware for tokens, phone, coordinates, message bodies, notes, flight fields. Sentry with `sendDefaultPii=false` and no session replay on chat, scan, selfie screens.
- Analytics: consent-gated, pseudonymous ids, no intent+location+time joins in the analytics store.

## 4. Privacy compliance (India first, GDPR-ready)
| Obligation | Design |
|---|---|
| DPDP notice & per-purpose consent | Privacy centre consents table, notice version, withdrawal as easy as grant |
| Data principal rights: access, correction, erasure, grievance | Download data (48 h), edit profile, delete account in the app or on the web (30 days; registration details locked 180 days), nominate someone by email, grievance officer contact in Help |
| Children's data | Adults-only (DPDP needs verifiable parental consent for under-18s, which we avoid by not serving them); under-18 → no processing beyond the closure record. No Aadhaar-based checks (needs MeitY/UIDAI approval) |
| DPDP timeline | Rules notified Nov 2025; consent-manager rules from Nov 2026; most duties from ~May 2027 — build to them now |
| Breach notification | Incident runbook: notify the Data Protection Board and affected users without delay, detailed report within 72 h (DPDP Rules 2025); keep processing logs ≥ 1 year |
| Retention limitation | Schedule in 04 §6, enforced by cron jobs with audit |
| Cross-border | Pilot data in India region; vendors under DPAs; EU users later → EU region or SCCs |
| IT Rules 2021 (intermediary) | Grievance officer; acknowledge in 24 h, resolve in 7 days; 36 h for unlawful content, 2 h for intimate images, 3 h for court/government orders (limits since 20 Feb 2026, counsel to confirm). Remind users of the rules at least every 3 months. Keep registration details 180 days after closure and removed content 180 days. See 11 · Legal pages |
| App stores | Apple 1.2 (filter, report, block, published contact) and 4.3(b) differentiation; Google dating + Child Safety Standards (published CSAE policy, in-app reporting, designated contact); in-app account deletion on both; Google also needs a web link that works without the app, names the app and developer, and says what is kept |

(This is an engineering design, not legal advice. A privacy lawyer and a CA review before launch.)

## 5. Trust & safety operations
- Queue priority: P0 under-18, threats, sexual content involving minors (hash hit) → 1 h; P1 unsafe meetup, harassment → 4 h; P2 fake, spam → 24 h.
- Auto-actions: hash hit = immediate removal + account freeze + report to police/SJPU under POCSO s.19 (India) and NCMEC where applicable; 2+ "unsafe"/"under 18" reports from independent accounts within a trip → auto-hide pending review.
- Moderator tools: case view (snapshot evidence only), templated actions, appeal handling, ban propagation (phone/device hash, no face data).
- Meetup safety: public airside venues only, share-with-contact link, check-in after 30 min, "felt unsafe" → P1 case + support call-back, emergency 112 and airport police desk per zone.
- Transparency: monthly internal safety metrics (reports per 1 k meetups, time to action).

## 6. Mobile app hardening
- Certificate pinning for API host (with backup pins); jailbreak/root signal fed into risk score (not a hard block).
- No secrets in the bundle; Expo config secrets only public keys.
- Screenshot protection flag on voucher screen (Android FLAG_SECURE; iOS blur on capture) to deter sharing.
- Barcode decode on device; image never written to disk outside the camera buffer.
