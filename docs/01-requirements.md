# Hopover · 01 · Software Requirements Specification

Status: draft v1 for review · 15 Dec 2026
Sources: Notion "Airport Dating & Networking | Product Spec" (FR-01…06, PR-01…04, extensions), Notion "Technical Architecture & Stack" draft (19 Nov 2026), the 79 screens of the Hopover design kit, and the installable demo app.
SDLC phase: Requirements (this doc) → Research (02) → Architecture (03) → Data (04) → Interfaces (05) → Security (06) → Repo & delivery (07).

---

## 1. Product in one paragraph

Hopover lets verified adult travellers who are physically inside the same airport terminal, at the same time, find each other for **Dating** or **Networking**, match only with mutual consent, chat, and optionally meet at a public venue inside security before they board. Sessions are short (typically 30 min to 4 h) and geo-fenced to a terminal zone. Airport **venue partners** (cafés, restaurants, bars, lounges, shops, wellness, services) and **travel partners** fund a free core through offers, vouchers and referrals. Nobody ever sees another person's gate, seat, flight number or exact location.

## 2. Stakeholders and actors

| Actor | Who | Uses |
|---|---|---|
| Traveller | Adult (18+) with a phone, at a supported airport | Mobile app (iOS, Android) |
| Trusted contact | Friend/family a traveller shares a meetup with | Public web link, no app |
| Partner owner | Business that runs one or more airport outlets | Partner portal (web) |
| Partner staff | Cashier / host at an outlet | Partner portal "Redeem" screen on a counter phone or tablet |
| Travel partner | OTA, airline, hotel, cab affiliate network | Server-to-server (links, webhooks) |
| Airport operator | e.g. DIAL for DEL | Data partner: terminal maps, venue list, co-marketing |
| Moderator | Trust & safety staff | Admin console |
| Support agent | Customer support | Admin console + help inbox |
| Operations | Airport, zone, venue data owners | Admin console |
| Partner manager | Sales/partnerships | Admin console (partners, offers) |
| Finance | Invoicing, payouts, reconciliation | Admin console (finance) |
| Administrator | Role grants, config, feature flags | Admin console |
| System | Schedulers, workers, push, email, SMS | Backend |

## 3. Scope

**In scope (v1, pilot at Delhi IGI T3):** accounts, two intent profiles, verification, airport check-in, flight/time window, discovery, likes and matches, chat, meetups, safety tools, notifications, privacy rights, venue directory, partner offers and vouchers with in-venue redemption, partner portal, admin console, analytics.

**Phase 2:** more airports (BOM T2, BLR T1/T2), travel-partner offers, prepaid deals with split payments, POS integrations, airport-operator data feeds, work-email verification at scale, multi-language UI beyond English and Hindi.

**Out of scope for now:** background location, live maps of people, in-app calls/video, paid subscriptions (kept as an option), web traveller app (the PWA stays a demo), group meetups, events.

---

## 4. Functional requirements: traveller app

IDs keep the Notion numbering (FR-01…06) and add sub-requirements. **M** = must for pilot, **S** = should, **C** = could.

### FR-01 Accounts and onboarding (M)
| ID | Requirement | Screen(s) |
|---|---|---|
| FR-01.1 | Sign in with phone OTP (default, +91), Apple, or Google. One account per verified phone. | Sign-in, Verify-code |
| FR-01.2 | OTP: 6 digits, 10 min expiry, resend after 30 s, max 5 sends/hour/number, auto-submit at 6 digits. | Verify-code |
| FR-01.3 | Account recovery by phone or email code; if both lost, support compares a new selfie with the profile photos, then deletes it. | Account-recovery |
| FR-01.4 | Returning users unlock with device biometrics (Face ID / fingerprint) guarding the stored session; no biometric data leaves the phone. | Welcome-back |
| FR-01.5 | Onboarding steps 1–9: name, birthday, intent, photos, prompts, networking details, selfie, permissions, house rules. Progress resumes where the user left. | Name … House-rules |
| FR-01.6 | Birthday entry (type or calendar). Under 18 → sign-up closed permanently for that phone/device/Apple/Google identity; the birthday can't be changed to retry. Only age is shown. | Birthday, Age-blocked |
| FR-01.7 | Choose Dating, Networking or both. Each intent has its own profile; data never crosses (dating photos/prompts never appear in Networking and vice versa). The other intent can be added later. | Intent, Mode-switch |
| FR-01.8 | Photos: 3–6 per dating profile, drag to reorder, first is main, crop/zoom, upload continues in background, face-quality check (rejects too dark / no face / group). | Photos, Photo-crop, Photo-uploading |
| FR-01.9 | Prompts: 2–3 from a versioned catalogue (Dating, Networking, Travel), 150 chars each, swap any time. | Prompts, Prompt-picker |
| FR-01.10 | Networking profile: role, industry, can-help-with tags, looking-for tags, experience lines, optional company name visibility. | Networking-details |
| FR-01.11 | Selfie liveness check (head turn). Pass → "verified" badge on both profiles. Selfie is deleted after the check; only result + timestamp kept. | Selfie-verify, Selfie-verified |
| FR-01.12 | Optional work-email verification for Networking ("Work verified"), domain checked against a free-mail blocklist; email and company never shown. | Verification-status |
| FR-01.13 | Accept house rules (versioned); acceptance stored with version and time. | House-rules |
| FR-01.14 | Edit profile any time with live preview of exactly what others see. | Edit-profile, Profile-preview |

### FR-02 Airport check-in (M)
| ID | Requirement | Screen(s) |
|---|---|---|
| FR-02.1 | Foreground location only ("While using the app"). Denied → instructions per OS; nothing else unlocks discovery. | Location-permission, Location-denied |
| FR-02.2 | Server verifies one fresh fix (lat, lng, accuracy, timestamp) against the airport geofence; exact coordinates discarded after verification. | Checkin-scan |
| FR-02.3 | App suggests terminal; user confirms terminal, before/after security, domestic vs international airside, and **zone** (A–D for DEL T3 airside). Domestic and international airside never see each other. Manual zone choice is allowed only after proximity passes. | Checkin-zone |
| FR-02.4 | Re-verify on app open and on return to foreground; if the fix lands in a different zone, ask "Looks like you moved to Zone D" and update walk times. | Zone-change |
| FR-02.5 | Location failure states: inaccurate, stale, outside airport, offline; "Enter zone manually" only after proximity passed. | Offline-error |
| FR-02.6 | One active trip session per account. End trip early, hide me, change zone. | Trip-pass, Hide-me-active |
| FR-02.7 | Session expires at the user's free-until time or on a hard cap (default 6 h) or on landing/next-day, whichever first; the server enforces it on every query. | Leaving-soon, Time-up, Trip-ended |

### FR-03 Flight and time window (M)
| ID | Requirement | Screen(s) |
|---|---|---|
| FR-03.1 | Scan boarding-pass barcode (PDF417 / Aztec / QR) **on device**; parse IATA BCBP fields to airline, flight, date, from/to. No image or raw barcode leaves the phone. | Boarding-pass-scan |
| FR-03.2 | Manual entry: airline, flight number, date (calendar, today…+30 days). Look up the schedule to fill departure and estimated boarding. | Flight-manual |
| FR-03.3 | User confirms or corrects "boarding around" and chooses how long they're free (15 min…3 h), which must end before boarding. | Time-window |
| FR-03.4 | Others only ever see a rounded range ("~45 min free"); flight, times, seat, PNR never shown or logged. | Privacy-centre |
| FR-03.5 | (S) Flight-status updates (delay, gate change) never change the free window by themselves; the app asks the user to confirm a new time. | — |
| FR-03.6 | (S) Same-flight is a private ranking signal only (keyed token), never a badge. | — |
| FR-03.7 | (C) Planned trips: users can add an upcoming departure; the system uses aggregate counts for "14 more travellers arriving in the next 2 h". | Empty-here |

### FR-04 Discovery (M)
| ID | Requirement | Screen(s) |
|---|---|---|
| FR-04.1 | Deck shows only people with an active session in the same terminal + side of security + domestic/international area, the same live intent, overlapping free time ≥ 10 min, not blocked either way, not already acted on this trip, passing each other's filters and visibility rules. | Here, Here-networking |
| FR-04.2 | Card shows first name, age (dating), role, main photo, one prompt, verified badge, overlap time, zone, walk time to the nearest good venue. Never distance in metres. | Here |
| FR-04.3 | Ranking: preference fit, overlap length, same zone, profile completeness, verified, freshness, mutual-likelihood (likes already received), private same-flight boost. Deterministic, explainable. | — |
| FR-04.4 | Filters (Dating): age range, show me (women/men/everyone), min free time, verified only, languages. Networking: tags. | Filters-sheet |
| FR-04.5 | Actions: like (whole profile or one photo/prompt), pass, open full profile, report/block. | Profile-detail, Photo-viewer |
| FR-04.6 | Empty state with "notify me", "try Networking", "widen to all of T3". | Empty-here |
| FR-04.7 | Visibility: everyone in my zone / verified only; hide me instantly; mode live toggles. | Settings, Hide-me-active, Mode-switch |
| FR-04.8 | People who leave (session ended, hidden, boarded) disappear within ≤ 30 s. | — |

### FR-05 Likes, connection requests and matches (M)
| ID | Requirement | Screen(s) |
|---|---|---|
| FR-05.1 | Dating like with optional private note (140 chars), tied to the exact prompt/photo version. | Like-sheet |
| FR-05.2 | Networking connect request with purpose (advice, hiring, partnership, just chat) and intro note (200 chars). | Connect-sheet |
| FR-05.3 | Likes received list with tabs (Liked you / You liked); notes stay hidden from the recipient until they like back (dating) or are shown with the request (networking). | Likes |
| FR-05.4 | Mutual like → exactly one match per pair per intent, created atomically; both get the match screen and a push. | Match, Networking-match |
| FR-05.5 | Pending likes expire when either person's session ends (product decision; revisit after pilot). | Likes |
| FR-05.6 | Daily like cap (default 50) and per-minute rate limits against spam. | — |
| FR-05.7 | Unmatch is final, ends chat and meetups, no notification text names the reason. | Toasts-dialogs |

### FR-06 Chat (M)
| ID | Requirement | Screen(s) |
|---|---|---|
| FR-06.1 | 1:1 text chat between matched members only; persisted before delivery; ordered by per-chat sequence; idempotent by client message id. | Chat-thread |
| FR-06.2 | Typing indicator, delivered/seen receipts, unread counts, offline queue with resend. | Chat-thread, Offline-error |
| FR-06.3 | Opener suggestions from the match context (prompt liked). | Chat-new-match |
| FR-06.4 | "Share my zone" posts a zone card (never coordinates). | Chat-thread |
| FR-06.5 | Chats persist after the trip ("Earlier trips"), until unmatch, block or deletion. | Chats, Time-up |
| FR-06.6 | Exchange contact / swap numbers is an explicit, mutual card (each side opts in), not free-text scraping. | Networking-match, Time-up |
| FR-06.7 | (S) Text safety: links and phone numbers in the first messages show a caution; harassment classifier flags to moderation. No images in v1. | — |

### FR-07 Meetups (M)
| ID | Requirement | Screen(s) |
|---|---|---|
| FR-07.1 | Either match can propose a venue from the curated list for their side of security, with walk time, open status, and a time (now / 15 / 30 min). | Meetup-propose |
| FR-07.2 | The venue must be open, public, reachable, and the meetup must end ≥ 10 min before the earlier boarding time; otherwise hidden. | Meetup-propose |
| FR-07.3 | Meetup confirmed only when the other accepts; any edit resets acceptance (versioned proposal). | Meetup-confirmed |
| FR-07.4 | Countdown, walk directions (landmark text), cancel, open chat. | Meetup-confirmed |
| FR-07.5 | Share meetup with trusted contacts: a link page showing who/where/when, live until the meetup ends, no app needed. | Share-meetup |
| FR-07.6 | Safety check-in push 30 min after start: Great / Fine / Felt unsafe (→ safety flow), optional rating. | Meetup-checkin |
| FR-07.7 | If the venue has an active partner offer, the confirmed meetup carries a voucher (see FR-12). | — |

### FR-08 Safety (M)
| ID | Requirement | Screen(s) |
|---|---|---|
| FR-08.1 | Block from profile, chat or safety sheet: immediate, both intents, all future trips, silent. Unblock later from Blocked people. | Block-confirm, Blocked-people |
| FR-08.2 | Report with reason (fake, inappropriate messages, unsafe, under 18, uses photos of me or pretends to be me, spam/selling, other), details, optional block. Reporter identity never revealed. | Report, Report-sent |
| FR-08.3 | Reports reviewed by a human within 24 h; "under 18" and "unsafe" are priority and can auto-hide the reported account pending review. Reporter is told the outcome without names. | Report-sent |
| FR-08.4 | Safety sheet in every chat: hide me, share meetup, unmatch, block, report, emergency. | Safety-sheet |
| FR-08.5 | Emergency: 112 (hold 2 s), airport police desk location for the zone, share live location with a chosen contact until stopped (explicit, time-boxed exception to foreground-only; see §9 decisions). | Emergency |
| FR-08.6 | Safety centre with tips, tools and national helplines per country. | Safety-centre |
| FR-08.7 | A report that someone uses photos of the reporter hides those photos at once, day or night, and a person acts within 1 h (legal limit 2 h). | Report, Admin-moderation |
| FR-08.8 | Remind every user of the rules and the consequences of breaking them at least every 3 months. | Rules-reminder |

### FR-09 Notifications (M)
| ID | Requirement |
|---|---|
| FR-09.1 | Push only for likes, matches, messages, meetups, time running out, safety check-ins, report outcomes. Never marketing by push without a separate opt-in. |
| FR-09.2 | Lock-screen text is generic by default ("You have a new match") and never contains intent, note text, venue or flight. |
| FR-09.3 | In-app notification inbox with read state. Time-sensitive pushes expire (e.g., meetup reminder after start time). |
| FR-09.4 | "Leaving soon" 10 min before free-until; offers to keep chats. |

### FR-10 Privacy and account rights (M)
| ID | Requirement | Screen(s) |
|---|---|---|
| FR-10.1 | Privacy centre: what others see vs. what stays private; per-purpose consents (location, selfie, personalisation, analytics, marketing), each withdrawable as easily as given, with history. | Privacy-centre |
| FR-10.2 | Download my data: zip of JSON + photos, link by email within 48 h, valid 7 days. | Download-data |
| FR-10.3 | Pause account (hide both profiles, keep data). | Delete-account |
| FR-10.4 | Delete account: profiles hidden immediately, profile, photos and chats erased within 30 days; registration details, safety reports and removed content locked for 180 days as Indian law requires, then erased; confirmation email. Also possible from a web page without the app: code by phone or email, one confirm page, and a help route for people who can use neither. | Delete-confirm, Account-deleted, Web-delete (5 phone, 2 desktop) |
| FR-10.5 | Grievance and support contact in-app (support chat + email); replies target ~10 min in pilot hours. Formal complaints: confirmed in 24 h; acted on in 2 h (intimate or faked images, impersonation) or 36 h (other unlawful content); resolved in 7 days. | Help-centre, Grievance |
| FR-10.6 | Users can name someone to use their data rights for them, by email during the pilot. | Privacy-centre |

### FR-11 Settings and preferences (M)
Theme (system/light/dark), reduced motion, text size, language (English, Hindi at pilot; Tamil, Bengali, Marathi, Telugu later), region, units, 12/24 h, discovery toggles, who can see me, notification categories, linked sign-ins, log out. (Settings, Language-region)

---

## 5. Functional requirements: venue and travel partners (new)

These were missing from the Notion spec beyond one line each. They are written to keep the traveller experience trustworthy: **partners pay for visibility of offers, never for access to people or data.**

### 5.1 Partner types
| Type | Examples at an airport | What they offer | How it fits a match |
|---|---|---|---|
| Café / quick service | coffee chains, tea bars, bakeries | 2-for-1 coffee, free pastry with two drinks | Default meetup place |
| Restaurant / bar | sit-down dining, pubs (age-gated) | % off bill for two, free starter | Longer overlaps (≥ 45 min) |
| Lounge | pay-per-use lounges | discounted day pass, pair entry | Networking, long layovers |
| Retail | bookshops, duty free, electronics | % off, gift with purchase | "Meet at the bookshop" landmark; post-match perk |
| Wellness | spa, massage, sleep pods | pair discount | Long layovers |
| Services | forex, SIM, luggage wrap, porter | flat discount | Utility perks for any user |
| Travel partner | OTA, airline, hotel, cab, eSIM | referral discounts on next trip | After trip ends; Trip-ended screen |
| Airport operator | DIAL (DEL) | data, maps, co-marketing, venue listings | Data + distribution partner |

### 5.2 Requirements
| ID | Pri | Requirement |
|---|---|---|
| FR-12.1 | M | **Venue directory** per terminal: name, brand, category, zone, side of security, landmark directions, opening hours (with exceptions), price band, seating notes (quiet / busy), photos, age restriction (bars), status (open/closed now). Curated by Operations; partners can propose edits that Ops approves. |
| FR-12.2 | M | Every venue, partner or not, is eligible as a meetup place if public and open. Partner status may add an "Offer" chip but **must not** reorder safety-critical filters (open, reachable, ends before boarding). Ranking boost for partners is capped and labelled "Offer". |
| FR-12.3 | M | **Offer types:** (a) Meetup offer: only for a confirmed meetup pair at that venue (e.g. "2 coffees for ₹199", "15% off for two"); (b) Traveller offer: any checked-in user in the terminal; (c) First-meetup perk funded by Hopover (marketing budget); (d) Travel referral (post-trip). |
| FR-12.4 | M | Offer rules: venue(s), validity window and days/hours, terms text, value type (percent, flat, fixed price, freebie), min spend, max discount, per-user and per-pair limits, total cap and/or daily budget, intent scope (dating, networking, both), age gate, stacking rules, status (draft → pending review → live → paused → ended). |
| FR-12.5 | M | **Voucher issuance:** when a meetup at a partner venue is confirmed, both members see one shared voucher in the meetup screen; it becomes redeemable from 15 min before start until 60 min after start (configurable). Traveller offers issue a personal voucher on tap ("Get offer"). |
| FR-12.6 | M | **Voucher display:** a live redemption screen (animated seal, server time) with a rotating code (QR + 4–6 characters, refreshes every 30 s, signed, offline-verifiable); "Redeem" is active only inside the venue's zone, during opening hours and before the earlier boarding time. Shows offer, venue, expiry. The voucher shows **no name, no intent, no photo** of the person ("Hopover offer for 2"). Screenshots are blocked on this screen. |
| FR-12.7 | M | **Redemption:** staff open the partner portal "Redeem" screen, scan the QR or type the code, see the offer terms, enter bill amount (for percent offers) and confirm; then apply a named "HOPOVER" discount on their own till and take payment as usual (UPI/card). One redemption per voucher; double-scan prevented; voidable by staff within 10 min. Fallback when the partner device is offline: the outlet's daily staff PIN entered on the traveller's phone, synced later. Target ≤ 15 s at the counter. Month-end reconciliation against the venue's POS "HOPOVER" discount report. |
| FR-12.8 | M | **Fraud controls:** voucher bound to account + device + session + venue, geofence check at redemption, short validity, per-venue anomaly alerts (redemptions without meetups, same staff many redemptions, velocity), and a monthly audit sample. |
| FR-12.9 | M | **Commercials:** per-redemption fee (flat or % of redeemed bill, target 8–15 %) per partner agreement; Hopover never collects the bill in v1 ("discount-only, venue collects"), which avoids taking on GST liability for the meal (s.9(5)) and payment-aggregator rules — CA and legal opinion required. Monthly GST (18 %) invoice on commission with an itemised statement of every redemption; partner deducts TDS; 7-day dispute window; offer terms locked once live and rate changes need notice. |
| FR-12.10 | S | **Partner portal:** sign-up/invite (incl. concessionaire HQ approver role), KYC (legal name, GSTIN, PAN, FSSAI for F&B, bank), outlets, staff accounts and roles (owner, manager, cashier), offer builder with preview, live/paused toggle, redemption scanner, redemption history, analytics (impressions, saves, meetups at venue, redemptions, average bill; aggregate only with minimum cohort 10), invoices, contract/terms acceptance, support tickets. |
| FR-12.11 | S | **Partner privacy:** partners never receive personal data of travellers. Analytics are aggregated and k-anonymised; no per-user export; no dating/networking split shown below a cohort threshold. |
| FR-12.12 | S | **Sponsored placement:** at most one "Featured venue" slot per terminal zone in Meetup-propose, clearly labelled; never inside the people deck; never pushes. |
| FR-12.13 | S | **Travel offers:** after trip end, show partner offers (hotel at destination, cab, eSIM, next flight) through referral links with an opaque click id; no itinerary or flight data in URLs; conversions via signed webhooks/postbacks; states click → booked → confirmed → cancelled/adjusted → paid. |
| FR-12.14 | C | **Pay in app (phase 2):** traveller pays the bill or buys a lounge/spa pass in-app via UPI Intent; split settlement to the partner's linked account with a T+1/T+2 hold (Razorpay Route / Cashfree Easy Split; Stripe Connect outside India). Requires CA/legal sign-off and refund/chargeback flows. |
| FR-12.15 | C | **POS integration:** auto-apply offers via POS partners for chains; webhook redemption confirmations. |
| FR-12.16 | C | **Airport operator feed:** import venue list, hours, zones and closures; push aggregate footfall insight back (anonymised, contract-bound). |
| FR-12.17 | C | **Off-peak offers and table hold:** venues set time windows when they want covers; optional 10-minute table hold for a confirmed pair. |

### 5.3 How the partner flow works (narrative)
1. Partner manager signs a partner (contract, rate card). Ops maps the partner's outlets to existing venue records (zone, side, landmark, hours).
2. Partner owner gets an invite to the portal, completes KYC, adds staff, and builds an offer. Hopover reviews the offer text (honest, no dating language, legal T&Cs) and sets it live.
3. Travellers see an "Offer" chip on that venue in Meetup-propose and in the Trip pass "Nearby perks" list.
4. Two matches confirm a meetup there → shared voucher appears for both.
5. At the counter, one of them shows the voucher; staff scan it in the portal, enter bill amount, confirm. Both phones show "Redeemed".
6. The redemption creates a ledger entry (fee). Month-end, Finance generates invoices; partner pays; disputes resolved in portal.
7. Partner sees aggregate results; Hopover sees offer ROI by venue and zone.

---

## 6. Functional requirements: admin console (M)
| ID | Requirement |
|---|---|
| FR-13.1 | Staff sign-in with SSO + MFA; roles: support, moderator, operations, partner manager, finance, administrator; least privilege; every action audited with reason. |
| FR-13.2 | Moderation queue: reports prioritised (under-18, unsafe, violent first), case view with only the evidence attached to the report (reported messages, profile snapshot), actions: dismiss, warn, hide content, suspend (time-boxed), ban (account + phone + device), escalate to law enforcement process. |
| FR-13.3 | Photo review queue for flagged uploads; prompt text review; automated classifier scores shown. |
| FR-13.4 | Support: user lookup by phone/email (masked), account state, verification state, consent history, data request status; no chat access without an open case. |
| FR-13.5 | Airport data: airports, terminals, geofences (polygon editor), zones, venues, hours, walk-time matrix, help desks, emergency numbers. |
| FR-13.6 | Partners and offers: partner records, contracts, rate cards, offer review, featured slots. |
| FR-13.7 | Finance: redemption ledger, invoices, credit notes, referral conversions, payouts (phase 2), exports for accounting. |
| FR-13.8 | Config: feature flags, like caps, session caps, prompt catalogue, house rules versions, kill switches per airport. |
| FR-13.9 | Dashboards: live travellers per terminal/zone/intent, overlaps, likes, matches, meetups, safety rate, redemptions. |

---

## 7. Non-functional requirements

| ID | Area | Requirement (pilot target → scale target) |
|---|---|---|
| NFR-01 | Availability | 99.5 % monthly for core API in pilot → 99.9 % at scale. Graceful offline mode for chat and vouchers. |
| NFR-02 | Latency | p95: discovery page < 400 ms, like/accept < 300 ms, message end-to-end < 500 ms on 4G, check-in verify < 1 s (server part < 200 ms). |
| NFR-03 | Freshness | Departed users removed from decks ≤ 30 s; zone change reflected ≤ 60 s. |
| NFR-04 | Capacity | Pilot: 1 airport, ≤ 2 k concurrent, ≤ 20 msg/s. Year 1: 10 airports, 50 k DAU, 10 k concurrent, 300 msg/s peak. Design must scale ×10 without rewrite of the data model. |
| NFR-05 | Mobile | iOS 16+, Android 9+ (API 28); app size < 60 MB; cold start < 2.5 s on mid-range Android; works on weak airport Wi-Fi (retry, compression, small payloads). |
| NFR-06 | Security | OWASP ASVS L2 for API and portals; OWASP MASVS-L1 for mobile; secrets only server-side; TLS 1.2+; encryption at rest; RLS deny-by-default. |
| NFR-07 | Privacy | Data minimisation; no raw location history; no boarding-pass images; per-purpose consent; DPDP Act 2023 + Rules; GDPR-ready for EU travellers; data residency in India for the pilot region. |
| NFR-08 | Safety | Human review of every report ≤ 24 h; priority ≤ 1 h, with someone on call day and night; CSAM zero tolerance with hashing and legal reporting. |
| NFR-09 | Accessibility | WCAG 2.2 AA equivalent on mobile: dynamic type, screen readers, 44 pt targets, reduced motion, contrast in both themes. |
| NFR-10 | i18n | All strings externalised; RTL-ready layout; local formats (time, units, currency); per-country helplines. |
| NFR-11 | Observability | Error tracking, traces, metrics and audit logs with PII redaction; alerting on SLOs. |
| NFR-12 | Cost | Pilot infra ≤ ~US$300/month excluding SMS and verification; unit-cost dashboards per active traveller. |
| NFR-13 | Maintainability | TypeScript end to end, shared contracts, ≥ 80 % unit coverage for domain rules, migrations versioned, every RLS policy tested. |
| NFR-14 | Compliance gates | Apple 1.2 UGC rules (filter, report, block, contact), Google Play dating + Child Safety Standards policy, IT Rules 2021 grievance officer, DPDP. |

## 8. Constraints and assumptions
- Small founding team (2–5 engineers), TypeScript skill set, India-first, global later.
- Location inside terminals is coarse; zone must be confirmed by the user; proximity ≠ proof of airside access.
- Boarding time is often not in the barcode; the user confirms it.
- Liquidity matters more than features: pilot needs density at one terminal at peak hours.
- Partners at Indian airports are mostly run by a few concessionaires (e.g. TFS, SSP, Devyani at DEL; Encalm lounges) under DIAL licences; deals are negotiated with concessionaire head offices and need DIAL approval, not outlet by outlet. Verify the current DEL T3 operators before outreach.
- DigiYatra data is not available to private apps; flights are confirmed by boarding-pass scan or manual entry.

## 9. Open decisions (need the founder's call before build)
| # | Decision | Recommended default |
|---|---|---|
| D1 | Do likes survive after a session ends? | Expire at session end (as designed); revisit with data. |
| D2 | Messaging when location is off / after trip | Allowed for existing matches; discovery needs a live session. |
| D3 | Emergency live-location sharing vs foreground-only promise | Allow as explicit, user-started, time-boxed share (max 2 h), with clear OS prompt. |
| D4 | Age assurance level | Self-declared DOB + selfie liveness with age estimation; ID check only on dispute. |
| D5 | Same-flight ranking consent | Separate toggle in Privacy centre, default off in pilot. |
| D6 | Voucher model at pilot | Per-redemption fee, traveller pays venue directly; no in-app payments. |
| D7 | Who funds first-meetup perks | Hopover marketing budget for pilot (₹ capped/day). |
| D8 | Featured venue slots | Allowed, one per zone, labelled, never in the people deck. |
| D9 | Phone required for every account | Yes (abuse control); Apple/Google add convenience only. |
| D10 | Pilot language set | English + Hindi; others after pilot. |

## 10. Acceptance criteria (pilot exit)
- A traveller can go from install to a confirmed meetup with a redeemed partner voucher in under 15 minutes in a field test at DEL T3.
- No traveller can learn another's gate, flight, seat, exact location or phone through the app or API (verified by a security test).
- Blocks take effect within 1 s across discovery, chat, push and vouchers.
- 100 % of reports get a human decision in 24 h during the pilot.
- Partner staff can redeem a voucher in ≤ 15 s, including the offline fallback.
