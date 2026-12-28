# Hopover: infrastructure, third-party services and compliance research

Researched 2026-12-15. All prices are **approximate list prices seen on 2026-12-15** unless a different date is stated. They exclude GST/VAT and change often, so re-check before you sign anything.
Labels used: **[verified]** = read on the official page. **[secondary]** = from a vendor blog, news or a law-firm summary. **[uncertain]** = from memory or conflicting sources, so confirm it first.

Product context: adults-only travellers in the same airport terminal match for dating or networking, chat, and meet at a cafe before boarding. Pilot: Delhi IGI T3. Stack: Expo/React Native, Supabase (Postgres + PostGIS), Next.js admin.

---

## 1. Supabase (core backend)

### Findings
- **Realtime limits by plan** [verified]

  | Limit | Free | Pro / Team |
  |---|---|---|
  | Concurrent connections | 200 | 10,000 |
  | Messages per second | 100 | 2,500 |
  | Channel joins per second | 100 | 2,500 |
  | Presence messages per second | 20 | 1,000 |

  On every plan: 100 channels per connection, Broadcast payload up to 3,000 KB on Pro and Team, and Postgres Changes payload up to 1,024 KB. Broadcast **Replay** keeps 72 h of messages. Limits can be raised through support.
  - Billing: Pro includes 500 peak connections, then $10 per 1,000. It includes 5M messages per month, then $2.50 per million.
- **Broadcast vs Postgres Changes** [verified]
  - Supabase recommends Broadcast "for scalability and security".
  - Postgres Changes runs one RLS check per subscriber per change. It runs on a **single thread**, so a bigger compute add-on does not make it meaningfully faster.
  - The docs say to switch to Broadcast above about 3,000 concurrent subscribers on the same changes.
  - To send database changes over Broadcast, use a trigger that calls `realtime.broadcast_changes()` on **private channels**, with RLS on `realtime.messages`.
- **Edge Functions** [verified]
  - Runtime limits: 256 MB memory, **2 s CPU time** per worker, 150 s idle timeout, and 400 s wall clock on Pro (150 s on Free). Async I/O doesn't count toward CPU time.
  - Bundle size: 20 MB built with the CLI.
  - Not supported: multithreaded Node libraries such as `sharp` and `libvips`, and outbound ports 25 and 587.
  - Pro includes 2M invocations, then $2 per million.
- **Queues** [verified]: Postgres-native, built on `pgmq`. Messages are guaranteed to be delivered and are read exactly once within a visibility window. They can be archived, and access is controlled with RLS.
- **Cron** [verified]: built on `pg_cron`, with schedules from every second to once a year. A job can call SQL or HTTP, such as an Edge Function. Supabase recommends **at most 8 jobs running at once, each under 10 minutes**.
- **PostGIS**: a supported extension (enable it under Database → Extensions). [verified via extensions docs; not re-read today]
- **Storage image transforms** [verified]: Pro plan and above only. Images can be up to 3000×3000 output, 50 MB and 110 MP. Output is WebP automatically (AVIF is "coming"). Transform options can be signed into a URL for private buckets. Pricing: 100 origin images included, then **$5 per 1,000 origin images**.
- **Regions** [verified]: **South Asia (Mumbai) `ap-south-1` is available.** You can't change a project's region later, only migrate to a new project. The "general region" option doesn't support read replicas.
- **Pricing** [verified]
  - **Free**: 500 MB database, 50k MAU, projects pause after 1 week of inactivity.
  - **Pro**: from $25/month. Includes 100k MAU (then $0.00325 per MAU), 8 GB disk, 250 GB egress, 100 GB storage, 7-day backups and 7-day logs.
  - **Team**: from $599/month. Adds SOC 2 and ISO 27001, 14-day backups, 28-day logs, and HIPAA as an add-on.
  - **Enterprise**: uptime SLA.
  - **Compute**: Micro $10 (covered by the credit), Small $15, Medium $60, Large $110 (2 dedicated vCPUs), XL $210.
  - **Add-ons**: PITR $100/month per 7 days of retention. Log drains $60/month each. Branching $0.01344 per branch-hour.
- **Read replicas** [verified]
  - Replication is asynchronous, so replicas lag behind the primary.
  - Supabase's guidance is to scale only when CPU stays above 70%. If the workload is under about 80% reads, upgrade compute instead, because replicas don't help writes.
  - Geo-routing for Auth, Realtime and Storage is "coming soon".
  - [uncertain] Replicas probably need Small compute or larger.
- **Branching** [verified]: Pro and above. Each Git branch gets its own isolated preview environment, billed per branch-hour.
- **Auth phone** [verified]
  - Built-in SMS providers: Twilio, Twilio Verify, MessageBird, Vonage, and TextLocal (community-supported).
  - WhatsApp OTP works only through Twilio or Twilio Verify.
  - The **Send SMS Hook** lets you plug in any provider. The docs name **MSG91 for India** as an example.
  - You can set test phone numbers with fixed codes.

### When teams outgrow Supabase
- **Postgres Changes fan-out**: it's single-threaded with per-subscriber RLS. Fix: use Broadcast.
- **Heavy work in Edge Functions**: the 2 s CPU cap and missing native image libraries push image processing and ML into a separate worker (Fly.io, Cloud Run, or AWS Lambda).
- **Connections**: Micro allows 60 direct and 200 pooler connections. More needs bigger compute.
- **One primary region**: there are no multi-region writes. Going global later means an EU or US project per data-residency zone, or migrating away.
- **Compliance and support**: SOC 2 needs Team ($599/month), and an SLA needs Enterprise.

Most consumer apps don't hit these limits below about 100k MAU. The usual first sign is Realtime fan-out or long-running background jobs.

### Recommendation for Hopover
- **Project setup**: Supabase Pro in `ap-south-1` (Mumbai), with separate prod and staging projects. Use branching for previews.
- **Chat**: persist messages in a `messages` table. A trigger runs `realtime.broadcast_changes()` to the private channel `match:<id>`. Use Presence only for typing and online status, which costs 1 Presence call per client per 30 s. **Don't use Postgres Changes for chat.**
- **Background work**: run it through pgmq queues (moderation jobs, push fan-out, flight polling), drained by Edge Functions triggered by pg_cron every 10–60 s.
- **Discovery**: PostGIS for check-in (`ST_Contains` on the terminal polygon) and for ranking venues by distance.
- **Profile photos**: use Storage transforms for thumbnails. **Turn transforms off for selfie and verification buckets.**
- **Backups**: add PITR before launch (+$100/month), because messages and safety reports are evidence.

### Cost notes (approximate, seen 2026-12-15)
| Stage | Estimate |
|---|---|
| Pilot (≤10k MAU, Micro or Small) | about $25–60/month |
| Growth (100k MAU, Medium or Large, PITR, a little Realtime overage) | about $250–400/month |
| SOC 2 needed | about $600+/month (Team plan) |

### Sources
- Realtime limits: https://supabase.com/docs/guides/realtime/limits
- Postgres Changes: https://supabase.com/docs/guides/realtime/postgres-changes
- Subscribing to database changes: https://supabase.com/docs/guides/realtime/subscribing-to-database-changes
- Edge Functions limits: https://supabase.com/docs/guides/functions/limits
- Queues: https://supabase.com/docs/guides/queues
- Cron: https://supabase.com/docs/guides/cron
- Image transformations: https://supabase.com/docs/guides/storage/serving/image-transformations
- Regions: https://supabase.com/docs/guides/platform/regions
- Pricing: https://supabase.com/pricing
- Read replicas: https://supabase.com/docs/guides/platform/read-replicas
- Branching: https://supabase.com/docs/guides/deployment/branching
- Phone login: https://supabase.com/docs/guides/auth/phone-login
- Send SMS Hook: https://supabase.com/docs/guides/auth/auth-hooks/send-sms-hook
- PostGIS: https://supabase.com/docs/guides/database/extensions/postgis

---

## 2. Alternatives (brief comparison)

| Option | Model and price (approximate, 2026-12-15) | Fit for Hopover |
|---|---|---|
| **Firebase** (Firestore + RTDB + Functions) [verified pricing] | Spark free tier. Blaze: 50k reads and 20k writes per day free. RTDB allows 200k concurrent connections per database. Phone Auth is billed per SMS through Identity Platform. Functions: 2M invocations free, then $0.40 per million. | Excellent mobile SDKs and FCM. **No geospatial SQL** (needs geohash workarounds), weak relational modelling for matches and moderation, and reads can get expensive in a swipe deck. Has a Mumbai region. |
| **AWS** (Aurora PostgreSQL + AppSync + Cognito + Lambda) | Pay per use. Aurora Serverless v2 has a minimum ACU cost [uncertain: about $45+/month floor]. AppSync subscriptions are priced per million messages and connection-minutes. | Most control. Rekognition and Liveness sit in the same account. Needs far more DevOps, so it's a later migration target, not MVP. |
| **Self-hosted Postgres + NestJS** (e.g. RDS + ECS, or Hetzner/Fly) | Infrastructure only: about $50–200/month. | Full control and no vendor limits, but you build Auth, Realtime (Socket.IO plus Redis) and storage yourself. A good exit path, because Supabase is plain Postgres. |
| **Convex** [verified] | Free & Starter: 1,000 concurrent sessions and 1M function calls, then $2.20 per million. Professional: $25 per developer per month, 10k sessions and 25M calls. Business: $2,500/month minimum. | Excellent reactive DX for chat. No PostGIS; geo would be manual. [uncertain] No India region. |
| **Stream Chat** [verified] | Free Build plan: 1,000 MAU and 100 concurrent connections. Start: $399/month annual for 10k MAU. Elevate: $599/month. 50k MAU Start: $1,849/month. | Ready-made chat UI, moderation and push. Gets expensive per MAU. |
| **Sendbird** [verified] | Free after trial (limited). Paid from $349/month annual ($399 monthly). | Similar to Stream. Enterprise-oriented. |
| **CometChat** [verified] | 10k tier: Basic $299/month, Advanced $399/month annual. Enterprise from $999/month. Quoted above 50k MAU. | Similar. |

### Recommendation
- **Stay on Supabase.** Chat is a simple 1:1 room per match, and Supabase Broadcast plus a Postgres table is enough.
- Managed chat SDKs would cost $300–2,000/month at pilot-to-growth scale and split moderation data across two systems.
- **Revisit** managed chat only if you add group chat, media threads or rich in-chat moderation tooling.

### Sources
- Firebase: https://firebase.google.com/pricing
- Convex: https://www.convex.dev/pricing
- Stream: https://getstream.io/chat/pricing/
- Sendbird: https://sendbird.com/pricing/chat
- CometChat: https://www.cometchat.com/pricing

---

## 3. Flight data APIs and IATA BCBP

### Findings
| Provider | What you get | Rough price (approximate, 2026-12-15) | Licensing |
|---|---|---|---|
| **AviationStack** [verified pricing] | Real-time and historical flights and schedules: departure and arrival terminal, gate, delay, status. [secondary: refresh rate on lower tiers can be slow] | Free: 100 requests/month, **non-commercial only**. Basic: $49.99/month for 10k requests (commercial). Next tier: $149.99/month for 50k requests. | Commercial use only on paid plans. |
| **AeroDataBox** [verified pricing] | Flight status by number and date, airport departures and arrivals (FIDS-like), with terminal, gate, delay and aircraft. Data comes from aggregated sources and ADS-B. | Through API.Market from $7.50/month, through RapidAPI from $8/month. Direct plans: $19, $99 and $499/month. | "Commercial use" is included, but **B2B derived-work sublicensing is separate** (from about $187–499/month). B2C display in your own app should fit "commercial use" [uncertain: read the ToS]. |
| **FlightAware AeroAPI** [verified] | Status, ETAs, gates and terminals, positions, push **alerts**, and Foresight predictions on Premium. | Personal: no minimum, $5/month free, **personal or academic use only**. **Standard: $100/month minimum**, business and B2C use, alerts, 5 result sets/s. Premium: $1,000/month minimum. Billed per query [uncertain: per-query rates on the page]. | Standard allows B2C derivative distribution. |
| **Cirium** (Sky API, formerly FlightStats) [secondary] | Enterprise-grade status, schedules and gates. Has a 30-day evaluation. | Volume-based and quoted. | Enterprise contract. |
| **OAG** Flight Info API [secondary] | Status, gates and terminals, delays and diversions. Free tier for evaluation. | Usage-based and quoted. | Enterprise. |

**IATA BCBP (Resolution 792)**
- Mandatory unique fields:
  - Format code `M`
  - Number of legs
  - Passenger name (20 characters)
  - Electronic ticket indicator
- Mandatory repeated fields, per leg:
  - Operating carrier PNR (7)
  - From and To airport (3+3)
  - Operating carrier (3)
  - Flight number (5)
  - **Date of flight as a Julian day of year (3), with no year**
  - Compartment code
  - Seat (4)
  - Check-in sequence number (5)
  - Passenger status
- Conditional and optional fields: marketing carrier, frequent-flyer number, document serial, selectee indicator, airline-specific data, and a version-dependent security or signature block.
- **Not in the barcode: boarding time, gate and departure time.** You have to fetch these from a flight API or ask the user.
- Symbologies:
  - Paper: PDF417
  - Mobile: Aztec, Data Matrix, QR
- [Field list cross-checked against the `iata_bcbp` parser API and IATA's guide. I couldn't extract the IATA PDF text locally, so treat the exact field lengths as [secondary].]

### Recommendation for Hopover
- **Scan on device.** Use `expo-camera` or a VisionCamera barcode scanner with PDF417, Aztec and QR enabled. Parse the fields on device.
- **Keep only** carrier, flight number, origin and destination, and the flight date.
  - Infer the year from the Julian day plus the current date in the airport's timezone.
- **Discard the PNR and full name**, or keep only a salted hash for de-duplication. A PNR plus a surname can give access to someone's booking.
- **Never upload the raw barcode string.**
- **Use the boarding pass as a trust signal, not proof of identity.** Cross-check:
  - the barcode name against the profile name (fuzzy match)
  - the flight date against today
  - From = DEL
- **Flight status for MVP: AeroDataBox** (cheap, gives terminal, gate and delay).
  - Cache per flight and date in Postgres.
  - Poll with pg_cron every 5–15 min for flights departing within 4 h of active check-ins.
  - Batch with airport FIDS-style calls (`/flights/airports/DEL`) to save quota.
- **Upgrade path: FlightAware AeroAPI Standard** ($100/month minimum) for push alerts and better gate data, or Cirium/OAG at scale.
- [uncertain] Gate data completeness for DEL T3 domestic flights varies by provider. Test with 50 real DEL flights before choosing.

### Sources
- AviationStack: https://aviationstack.com/pricing
- AeroDataBox: https://aerodatabox.com/pricing/
- FlightAware AeroAPI: https://www.flightaware.com/commercial/aeroapi/
- Cirium developer site: https://developer.flightstats.com/getting-started/
- OAG: https://www.oag.com/flight-info-api, https://developers.oag.com/
- IATA BCBP implementation guide v7: https://www.iata.org/contentassets/1dccc9ed041b4f3bbdcf8ee8682e75c4/2021_03_02-bcbp-implementation-guide-version-7-.pdf
- `iata_bcbp` parser fields: https://docs.rs/iata_bcbp/0.1.1/iata_bcbp/struct.Leg.html
- Wikipedia BCBP overview: https://en.wikipedia.org/wiki/Bar_Coded_Boarding_Pass

---

## 4. Airport reference data

### Findings
- **OurAirports** [verified]
  - Daily CSVs: airports, runways, frequencies, countries, regions and navaids.
  - **Released to the public domain.**
  - Has IATA and ICAO codes, coordinates, type and municipality.
  - [uncertain] I believe it has **no timezone column**.
- **Timezones**: derive the IANA timezone from coordinates using `timezone-boundary-builder` data or a library such as `geo-tz`. Alternatively, use OpenFlights `airports.dat` (has a tz column, ODbL licence) [uncertain: OpenFlights data is stale]. DEL is `Asia/Kolkata` (UTC+5:30, no DST).
- **OpenStreetMap**
  - Terminals are tagged `aeroway=terminal` (building polygons). Indoor features use Simple Indoor Tagging (`indoor=room|area|corridor`, a mandatory `level`, and `room=*`). Shops and cafes inside terminals are often mapped as POIs with `level`.
  - Licence: ODbL. You must give **attribution**, and a **derivative database** that you distribute publicly is share-alike.
  - Indoor coverage of IGI T3 in OSM is [uncertain]. Check it in Overpass.
- **Indoor maps of DEL T3**: there's no open, authoritative indoor dataset. Commercial indoor platforms are covered in section 12.

### Recommendation for Hopover
- Seed the `airports` table from OurAirports (IATA, ICAO, name, lat/lon) and add `tz` computed from coordinates.
- Draw the **check-in geofence polygons yourself** in the admin (PostGIS `geography(Polygon)`):
  - Start from the OSM T3 outline as a reference.
  - Buffer it about 50–100 m for GPS error.
  - Keep separate polygons for the airside and landside zones, if you want to target airside only.
  - Store `source` and `attribution` fields.
- Use OSM only as a reference, and credit it in the app's About screen.

### Sources
- OurAirports data: https://ourairports.com/data/
- OSM terminal tag: https://wiki.openstreetmap.org/wiki/Tag:aeroway=terminal
- Simple Indoor Tagging: https://wiki.openstreetmap.org/wiki/Simple_Indoor_Tagging
- OSM licence: https://www.openstreetmap.org/copyright

---

## 5. SMS OTP in India

### Findings
- **DLT (TRAI TCCCPR 2018)** [secondary + TRAI directions]
  - Every commercial SMS to an Indian number must come from a **Principal Entity (PE) registered on an operator DLT portal** (Jio, Airtel, Vi, BSNL, etc.). Registering on one portal syncs to all.
  - The PE needs a **registered header** (sender ID) and **pre-approved content templates**. An OTP is a "Service Implicit" (transactional) template.
  - Registration needs company details (PAN/TAN, address, entity type) and is validated with OTPs to the registrant's mobile and email.
  - A TRAI direction of 18-Nov-2025 requires template variables to be pre-tagged by type, with numeric placeholders holding digits only. Templates with more than 3 variables need justification.
  - [secondary] Header suffixes (-P/-S/-T/-G) mark the message category (2025 amendment). Sources disagree on the effective date.
  - [secondary] Since 2024, URLs, APKs and call-back numbers in templates must be whitelisted.
  - Registration fee: [uncertain] about ₹5,000–6,000 one-time on some portals.
  - Unregistered traffic is blocked or scrubbed.
- **International routes**: vendor blogs claim international SMS routes skip DLT but show random numeric senders and cost more [secondary/unverified]. **Don't depend on this.**
- **Providers**
  - **MSG91** (Indian aggregator): about ₹0.16–0.25 per SMS plus 18% GST [secondary]. Has an OTP widget and helps with DLT. Bills WhatsApp at Meta's rates with no markup.
  - **Twilio Verify** [verified]: **$0.05 per successful verification** plus the per-SMS channel fee (the India SMS rate is on Twilio's country page). Failed and expired codes don't pay the $0.05 fee, but SMS sends are always charged. Includes **Fraud Guard** against SMS pumping, and enterprise discounts above 100k verifications per month. [uncertain] Whether Twilio Verify uses pre-registered DLT templates for India. Confirm with Twilio.
  - **Gupshup**: Indian provider with SMS and WhatsApp. Pricing is quoted [not verified today].
- **WhatsApp OTP** [verified]
  - Since 1 July 2025, Meta charges **per message** by category and market. The "Authentication" category has volume tiers.
  - There's an INR rate card for India, and **India rates in INR don't change on 1 Jan 2027** (USD India rates go down).
  - [uncertain] The India authentication rate is about ₹0.12 per message, cheaper than SMS plus the Verify fee. Get the exact figure from Meta's CSV rate card.
- **SMS pumping fraud** [verified, Twilio docs]
  - Fraudsters trigger OTPs to premium or number ranges they control.
  - Mitigations: geo-permissions (allow +91 only at pilot), per-number, per-IP and per-device rate limits, exponential back-off, CAPTCHA or app attestation before sending, Fraud Guard, and alerts on conversion rate.
- **Supabase Auth**: has native Twilio, Twilio Verify, MessageBird and Vonage. Use the **Send SMS Hook** for MSG91 or Gupshup. Supabase Auth also has built-in OTP rate limits (configurable in the dashboard).

### Recommendation for Hopover
- **Pilot (India only)**: Supabase phone auth with the **Send SMS Hook calling MSG91**, under Hopover's own DLT PE registration, header (e.g. `HOPOVR`) and one OTP template.
  - Add a WhatsApp OTP channel through MSG91 or Twilio as a cheaper and more reliable option for users.
- **Abuse controls**:
  - Gate OTP sends behind **Play Integrity / App Attest**, using Firebase App Check or a custom check.
  - Limit to 3 sends per number per hour and 10 per device per day.
  - Allow only `+91` at pilot.
- **Global**: switch the hook to **Twilio Verify**, or route by country (India to MSG91, rest of world to Twilio Verify).
- **Lead time**: register the DLT entity 2–4 weeks before launch, because template approval takes time [uncertain on timing].

### Cost notes (approximate, seen 2026-12-15)
- India SMS OTP: about ₹0.2 per send, plus resends (about 1.3 sends per login).
- 10k logins/month: under ₹5k/month on MSG91. On Twilio Verify, at least $500/month in base fees alone.

### Sources
- TRAI direction, 18-Nov-2025: https://trai.gov.in/sites/default/files/2025-11/Directions_18112025_0.PDF
- BSNL DLT Code of Practice: https://bsnl.co.in/opencms/export/finresult/CoP_Entities_13112024_FINAL.pdf
- India SMS guidelines (vendor): https://www.messagecentral.com/sms-guideline/india
- MSG91 pricing: https://msg91.com/pricing/otpwidget
- Twilio Verify pricing: https://www.twilio.com/en-us/verify/pricing
- Twilio fraud prevention: https://www.twilio.com/docs/verify/preventing-toll-fraud
- WhatsApp pricing: https://developers.facebook.com/docs/whatsapp/pricing
- Supabase phone login: https://supabase.com/docs/guides/auth/phone-login
- Supabase Send SMS Hook: https://supabase.com/docs/guides/auth/auth-hooks/send-sms-hook

---

## 6. Selfie liveness and age assurance

### Findings
- **AWS Rekognition Face Liveness** [verified]
  - Detects spoofs from a short selfie video: printed or digital photos, masks, replays and deepfakes.
  - Price: **$0.015 per check** for the first 500k per month, then $0.0125.
  - **Available in Mumbai (ap-south-1)** [secondary: product page lists 5 regions].
  - **Expo support**: official SDKs exist only for React web, native iOS and native Android. React Native or Expo needs a **community Expo module** (`expo-face-liveness-for-aws-amplify`) or your own native module [uncertain: maintenance status].
  - Pair it with `CompareFaces` ($0.001 per image) to check that profile photos match the verified selfie.
- **HyperVerge** (India, used by Indian fintechs): face liveness, face match, ID OCR, and DigiLocker and Aadhaar flows for regulated customers. Usage-based, about $0.04–0.42 per check by feature [secondary, from HyperVerge's own blog]. Has mobile SDKs [uncertain: React Native wrapper].
- **Veriff** [secondary]: about $0.80–1.89 per verification with $49–209 monthly minimums. Covers document and selfie.
- **Persona**: modular, quoted pricing (the public page has no unit price).
- **Yoti**: leading **facial age estimation** (no document needed) plus ID checks. Quoted pricing [page unreachable today].
- **Onfido** (Entrust): document plus biometric. Quoted.
- **Aadhaar and DigiLocker**
  - Private-entity Aadhaar authentication is allowed again under the **Aadhaar Authentication for Good Governance Amendment Rules (31-Jan-2025)**, but only **with UIDAI's recommendation and MeitY approval**, and for approved purposes.
  - Under the **Aadhaar (Authentication and Offline Verification) Amendment Regulations (9-Dec-2025)**:
    - Offline e-KYC and Aadhaar Verifiable Credential flows through the Aadhaar app **require UIDAI registration**.
    - QR or physical-copy verification doesn't.
  - Collecting Aadhaar numbers creates heavy storage and masking duties.
  - DigiLocker "requester" onboarding for private apps is possible but needs approval [uncertain].
  - **Not suitable for an MVP dating app.**

### Recommendation for Hopover
- **Verification at MVP**: phone OTP, then **Rekognition Face Liveness**, then CompareFaces against every uploaded profile photo, then a "Verified" badge.
  - Store only the liveness audit image or reference and the match score, in a private bucket with a short retention.
  - Treat the face template as sensitive biometric data and delete it on account deletion.
- **Age gate (adults only)**:
  - Ask for date of birth and block anyone under 18.
  - Add an **age-estimation check** (Yoti or HyperVerge) on the liveness frame. If the estimate is under 21–23, escalate to an ID check (Veriff or HyperVerge doc plus face).
  - This avoids triggering DPDP's verifiable parental consent duty, because you don't knowingly process children's data.
  - Rekognition `DetectFaces` AgeRange is too wide to use as a gate [uncertain: accuracy].
- **No Aadhaar at MVP.** Revisit DigiLocker only if regulators or app stores require hard age verification in India.

### Cost notes (approximate, seen 2026-12-15)
- Liveness plus face match: about $0.017–0.02 per user, once.
- 10k sign-ups: about $200.
- ID-check escalation (about 10% of users at about $1): about $1,000 per 10k sign-ups.

### Sources
- Rekognition pricing: https://aws.amazon.com/rekognition/pricing/
- Face Liveness product page: https://aws.amazon.com/rekognition/face-liveness
- Face Liveness FAQ: https://docs.aws.amazon.com/rekognition/latest/dg/face-liveness-faq.html
- Amplify Liveness component: https://ui.docs.amplify.aws/react/connected-components/liveness
- Community Expo module write-up: https://dev.to/olawalethefirst/how-i-bridged-aws-face-liveness-to-expo-with-a-native-module-2o49
- HyperVerge liveness guide: https://hyperverge.co/blog/face-liveness-detection/
- Persona pricing: https://withpersona.com/pricing
- UIDAI Good Governance press release: https://uidai.gov.in/images/Press_Release-Aadhaar_Authentication_Good_Governace.pdf
- Mondaq on the Dec-2025 regulations: https://www.mondaq.com/india/compliance/1721358/
- TechCrunch, Feb 2025: https://techcrunch.com/2025/02/02/india-expands-aadhaar-authentication-for-businesses-raising-privacy-concerns/

---

## 7. Image moderation and CSAM

### Findings
- **AWS Rekognition `DetectModerationLabels`** (Group 2) [verified]: about **$0.001 per image** for the first 1M, then tiered. 1,000 images per month free in the free tier. Custom Moderation adapters are available. Runs in the same AWS account as Liveness.
- **Google Cloud Vision SafeSearch** [secondary]: first 1,000 units per month free, then about $1.50 per 1,000 [uncertain: may be free when bundled with Label Detection].
- **Hive** [secondary from official page]: visual moderation about **$3 per 1,000 requests**, text $0.50 per 1,000. Strong NSFW and CSAM classifiers, plus a CSAM hash-matching partnership with Thorn [uncertain].
- **Sightengine** [verified]: $29/month for 10k operations, $99/month tier, then $0.002 per operation. Covers nudity, weapons, minors, text-in-image and more.
- **CSAM hashing**
  - **Microsoft PhotoDNA** Cloud Service is free for vetted organisations, subject to application and approval [uncertain: current eligibility].
  - **Cloudflare CSAM Scanning Tool** is free for Cloudflare customers. It is configured to report to NCMEC (US) [uncertain re non-US].
  - **Thorn Safer** is commercial.
- **Reporting obligations**
  - **US**: providers based in the US must report to NCMEC CyberTipline (18 U.S.C. §2258A).
  - **India**:
    - The Supreme Court (Just Rights for Children, Sept 2024) held that intermediaries must report to the **SJPU or local police under POCSO §19/§20**. Removing the content or reporting only to NCMEC doesn't preserve IT Act §79 safe harbour.
    - Also use the National Cyber Crime Reporting Portal (cybercrime.gov.in).
    - Keep the evidence. The IT Rules require preserving removed content and records for **180 days**.
    - In Aug 2026, the Supreme Court flagged platforms' POCSO reporting gaps [secondary].

### Recommendation for Hopover
- **Every uploaded photo** goes to a queue job:
  1. Hash-match first (PhotoDNA, if approved, or Hive or Safer).
  2. Then Rekognition moderation (nudity, minors, violence, hate symbols).
  3. Then a face-present check.
  4. Auto-reject at high confidence and send grey-zone images to the admin review queue.
- Chat images are optional at MVP. **Text-only chat at launch removes most of the risk.**
- **Text**: keyword and PII filters, plus an LLM or Hive text classifier for harassment and solicitation.
- **CSAM runbook** (written down, not optional):
  - Preserve the evidence in a locked bucket.
  - Report to the local police or SJPU and to cybercrime.gov.in.
  - Report to NCMEC if a US nexus arises.
  - Ban the account and its device.
  - Name a **child-safety point of contact**, which Google Play also requires.

### Cost notes (approximate, seen 2026-12-15)
- About 5 photos per user at $0.001 each (Rekognition): about $0.005 per user. Hive at $0.003 per image: about $0.015 per user.

### Sources
- Rekognition pricing: https://aws.amazon.com/rekognition/pricing/
- Cloud Vision pricing: https://cloud.google.com/vision/pricing
- Hive pricing: https://thehive.ai/pricing
- Sightengine pricing: https://sightengine.com/pricing
- India legal summary (Global Child Exploitation Policy): https://globalchildexploitationpolicy.org/legal-summaries/india
- Analysis of the Supreme Court ruling: https://www.globalchildexploitationpolicy.org/articles/indias-supreme-court-ruling-both-clarifies-and-complicates
- Business Today, Aug 2026: https://www.businesstoday.in/technology/news/story/supreme-court-flags-social-media-platforms-over-pocso-reporting-compliance-seeks-centres-response-549532-2026-08-17
- PhotoDNA: https://www.microsoft.com/en-us/photodna

---

## 8. India DPDP Act 2023 + DPDP Rules 2025, IT Rules 2021, GDPR

### Findings: DPDP
- **Notification and phasing** [verified, PIB + secondary]: the Rules were **notified 13/14 Nov 2025**.
  - **Immediately**: Rules 1, 2 and 17–21 (the Board).
  - **+12 months (about 13–14 Nov 2026, now in force)**: Rule 4, Consent Manager registration.
  - **+18 months (about 13 May 2027)**: the substantive duties (Rules 3, 5–16, 22, 23), covering notice, security, breach, retention, children and SDF.
  - Hopover launches inside the transition, but **build to the final rules now**.
- **Consent**: a separate, clear, itemised consent notice for each purpose, and withdrawal as easy as giving consent. **Consent Managers** are optional intermediaries that must be Indian companies registered with the Board. Hopover doesn't need to use one.
- **Children (<18)**: needs **verifiable parental consent**. Profiling, tracking and targeted advertising aimed at children are banned. Hopover is adults-only, so use an age gate (section 6) and delete any account found to belong to a minor.
- **Breach notification** [secondary, Rule 7]:
  - Tell affected Data Principals **without delay**, in plain language: what happened, the impact, mitigation, and a contact.
  - Tell the **Board immediately**, with a **detailed report within 72 hours** (extendable by the Board).
  - Penalty for failing to notify: up to ₹200 crore.
- **Security safeguards**: encryption, access control, logs and monitoring, backups, and contract clauses with processors.
  - Rule 6 [secondary]: keep logs for **at least 1 year**. Rule 8(3) [secondary]: keep personal, traffic data and logs for **at least 1 year** (sources disagree on how far this applies).
  - Penalty: up to ₹250 crore.
- **Retention and erasure**:
  - Erase data once its purpose ends.
  - Third Schedule classes (large e-commerce, online gaming and social media intermediaries above user thresholds, e.g. 2 crore registered users for social media [uncertain]) must erase after **3 years of inactivity, with 48 h prior notice**.
- **Significant Data Fiduciary**: the government designates SDFs based on volume, sensitivity and risk. SDFs need an **India-based DPO**, a yearly DPIA and audit, and algorithmic due diligence, and may face localisation directions. A dating app with biometric and location data could be designated once it reaches scale [uncertain].
- **Cross-border transfer**: allowed except to countries the government restricts by notification. Hosting in Mumbai avoids the question entirely.
- **Contact**: publish a DPO or designated-officer contact, and set up grievance redress.

### Findings: IT Rules 2021 (intermediary)
- Hopover hosts user content (profiles, chat), so it's an **intermediary**. It must:
  - publish terms, a privacy policy and a user agreement
  - appoint a **Grievance Officer** and publish their name and contact
  - **acknowledge complaints within 24 h**
  - resolve them within **15 days**. [secondary] The Feb-2026 amendment shortened some disposal times, with sources citing 7 days. **Confirm against the gazette.**
- **Non-consensual intimate imagery and impersonation**: removal within **24 h** under the 2021 text. The **amendment effective 20-Feb-2026 cut this to 2 h** [secondary].
- **Government or court takedown orders**: 36 h, **cut to 3 h** in 2026 [secondary].
- **Significant Social Media Intermediary** (≥ 50 lakh registered users in India): Chief Compliance Officer, Nodal Contact and Resident Grievance Officer (all India-resident), monthly compliance reports, and an option for voluntary user verification. Doesn't apply at pilot.
- **Records**: preserve removed content and records for 180 days. Report cyber incidents to **CERT-In within 6 hours** (CERT-In Directions, Apr 2022) [from memory: verify].

### Findings: GDPR (for the global rollout)
- **Lawful basis**: consent or contract.
- **Special-category data**:
  - **biometric data for identification** (the liveness and face template)
  - **sex life and sexual orientation** (dating preferences)
  - These need **explicit consent** under Art. 9.
- **A DPIA is required**, because this is large-scale location, biometric and special-category processing.
- **Breach**: notify the supervisory authority within **72 h** (Art. 33).
- **Representative**: an EU representative under Art. 27 if you have no EU establishment.
- **Transfers**: SCCs for India (no adequacy decision). Run an EU-region Supabase project for EU users.
- **Rights**: access, erasure and portability. [From memory, standard GDPR]

### Recommendation for Hopover
- **Consent**: split consent screens for:
  1. core service (phone, profile)
  2. **location check-in** (only while active)
  3. **biometric liveness**
  4. dating preferences
  5. marketing and analytics

  Log consent records with version, time and purpose, kept for at least 1 year.
- **Data minimisation**:
  - Store only the airport and terminal zone and the check-in timestamp, **not raw GPS trails**.
  - Expire the check-in when the flight departs.
  - Delete the boarding-pass PNR.
- **Auto-delete**: chats some period after the match expires (e.g. 30–90 days), unless they're attached to a safety report.
- **Retention schedule**:

  | Data | Keep for |
  |---|---|
  | Safety reports and moderation evidence | 180 days or longer (legal hold) |
  | Security logs | 1 year |
  | Deleted accounts | Purge within 30 days |

- **Breach runbook**: inform the Board within 24 h and send the detailed report within 72 h. Notify users without delay. Notify CERT-In within 6 h.
- **People**: name a Grievance Officer and a DPO contact (in India) from day one, and publish both in the app and on the website.

### Sources
- PIB backgrounder: https://pib.gov.in/PressReleasePage.aspx?PRID=2190655
- Rules PDF (PIB): https://static.pib.gov.in/WriteReadData/specificdocs/documents/2025/nov/doc20251117695301.pdf
- YourStory on the phasing: https://yourstory.com/2025/11/digital-personal-data-protection-dpdp-rules-2025-rollout-over-18-months
- Rule 7 text: https://www.dpdpa.com/dpdparules/rule7.html
- Taxmann on Rule 7: https://www.taxmann.com/post/blog/personal-data-breach-intimation-rule-7-dpdp
- Bar & Bench: https://www.barandbench.com/view-point/meity-notifies-final-digital-personal-data-protection-rules-2025
- SCC Online: https://www.scconline.com/blog/post/2025/12/26/digital-personal-data-protection-rules-2025-key-highlights/
- IT Rules FAQ: https://static-ai.asianetnews.com/FAQ_Intermediary_Rules_2021.pdf
- 2026 IT Rules amendment (Shardul Amarchand Mangaldas): https://www.amsshardul.com/wp-content/uploads/2026/02/Legislative-Update-IT-Rules-Amendment.pdf
- ThePrint on the 3-hour rule: https://theprint.in/india/governance/36-hr-takedown-window-cut-to-3-hrs-centre-notifies-it-rules-amendment-to-tighten-noose-on-deepfakes/2851104
- Outlook on the 2-hour window: https://www.outlookindia.com/national/centre-cuts-sensitive-content-takedown-window-to-2-hours-all-you-need-to-know
- GDPR text: https://gdpr-info.eu/

**Get Indian counsel to confirm** the exact sub-rule timelines from the 2026 amendment.

---

## 9. App store rules

### Findings: Apple [verified, App Store Review Guidelines]
- **1.2 UGC**: apps with user-generated content must have:
  - a method to **filter objectionable material**
  - a way to **report** content, with timely responses
  - a way to **block** abusive users
  - **published contact information**

  Apps used mainly for porn, "Chatroulette-style" or random anonymous chat, or "hot-or-not" objectification may be removed.
- **1.1.4**: "hookup" apps that facilitate prostitution or trafficking are rejected. **Position Hopover as dating and networking with verified identities and meetings in public venues.**
- **4.3(b) Spam**: dating is a "well established" category. New dating apps are accepted only if they offer a "meaningfully different" experience. **In the review notes, stress the airport, boarding-pass verification and time-boxed angle.**
- **Other rules**:
  - 5.1.1(v): **in-app account deletion** is required.
  - 5.1.5: location only when relevant to a feature.
  - 2.3.6: answer the age-rating questions honestly. Expect **18+**.
  - 4.8: offer Sign in with Apple only if you offer third-party social login. Phone OTP alone is fine.
  - 4.7.5 / 1.2.1(a): use an age-restriction mechanism based on verified or declared age.

### Findings: Google Play
- **Child Safety Standards policy** [verified]: applies to **Social and Dating** apps (fully enforced from about Mar-2025). You must:
  1. **publish CSAE standards** on a globally accessible web page and link it in Play Console
  2. provide an **in-app feedback or reporting mechanism**
  3. take action on CSAM, including removal, and comply with law and reporting
  4. name a **child-safety point of contact**
- **Location** [verified]: foreground location is preferred. **Background location needs a Permissions Declaration and "significant benefit" to the core feature.**
- **Data safety form**: declare every data type and SDK, including precise location, photos, phone and biometrics. **Account deletion** must be available in the app *and* through a web link.
- **Photos and videos permissions**: use the system photo picker rather than `READ_MEDIA_IMAGES` unless you need broad access [from memory: policy since 2024].

### Recommendation for Hopover
- **Foreground-only location**: take a single check-in fix at the airport, then re-check on app foreground. No background location, which avoids the Play declaration and Apple scrutiny.
- **Safety features on every profile and chat**: block and report, profile-photo moderation, a CSAE standards page, and a safety centre.
- **Account deletion** in the app and on the web.
- **Store setup**: 18+ age rating, a demo account plus a test boarding-pass image and a location workaround for reviewers. **App review can't physically go to DEL T3.** Provide a reviewer bypass flag such as a "demo airport".

### Sources
- Apple guidelines: https://developer.apple.com/app-store/review/guidelines/
- Play Child Safety Standards: https://support.google.com/googleplay/android-developer/answer/14747720
- Play background location: https://support.google.com/googleplay/android-developer/answer/9799150
- Play data safety: https://support.google.com/googleplay/android-developer/answer/10787469
- Play photo and video permissions: https://support.google.com/googleplay/android-developer/answer/14115180

---

## 10. Push notifications and Expo services

### Findings
- **Expo Push Service** [verified]: free. **600 notifications per second per project**; requests above that fail until the rate drops. Delivery is at-least-once. Notification content is kept only in memory and queues. You still need your own FCM (HTTP v1) and APNs key credentials.
- **FCM and APNs**: free. [uncertain] FCM HTTP v1 default quota is about 600k messages per minute per project. Use the APNs token-based (.p8) key.
- **Expo Build, Update and Submit (formerly EAS)** [verified]

  | Plan | Price | Builds | Update MAUs |
  |---|---|---|---|
  | Free | $0 | 15 Android + 15 iOS builds/month, low-priority queue (can be 90+ min) | 1k |
  | Starter | $19/month | $45 build credit | 3k |
  | Production | $199/month | $225 build credit | 50k, 1 TiB bandwidth |
  | Enterprise | from about $1,000 credit | | |

  Update bandwidth beyond the allowance is $0.10 per GiB.

### Recommendation for Hopover
- Send push through the **Expo push API from a pgmq consumer** (an Edge Function).
  - Batch 100 per request.
  - Read the receipts and prune `DeviceNotRegistered` tokens.
- For matches and messages, use **data-light notifications**: say "New match" without names or photos on the lock screen, for privacy.
- **Expo Starter** for the pilot. Move to Production once OTA updates reach more than 3k MAU.

### Sources
- Expo push FAQ: https://docs.expo.dev/push-notifications/faq/
- Expo pricing: https://expo.dev/pricing
- FCM: https://firebase.google.com/docs/cloud-messaging

---

## 11. Observability and analytics

### Findings
- **Sentry** [verified]
  - Developer plan (free): 5k errors.
  - Team: $26–29/month for 50k errors.
  - Business: $80–89/month.
  - Usage pricing: replays $0.00375 each, logs $0.50 per GB.
  - Has US and EU (DE) data regions [from memory]. Expo has first-class integration through `@sentry/react-native` and an Expo config plugin.
- **PostHog** [verified]
  - Free each month: 1M analytics events, 5k web replays / 2.5k mobile replays, 1M feature-flag requests, 100k exceptions.
  - Then about $0.00005 per event.
  - US or EU cloud, or a self-hosted hobby deployment.
  - [uncertain] No India region.
- **Privacy-friendly alternatives**: Aptabase (mobile, open source, EU), TelemetryDeck, Plausible (web/admin), and self-hosted PostHog or Umami.

### Recommendation for Hopover
- Use **Sentry** for crashes and performance, with PII scrubbing on and no screenshots or replays on chat or verification screens.
- Use **PostHog Cloud EU** for product analytics and feature flags:
  - Only **pseudonymous IDs**.
  - **No precise location, no message text, no photos.**
  - Session replay disabled, or limited to onboarding with masking.
  - Ask for analytics consent separately (DPDP or GDPR).
- If regulators push for India-only data, self-host PostHog in ap-south-1 later.

### Sources
- Sentry pricing: https://sentry.io/pricing/
- PostHog pricing: https://posthog.com/pricing
- Aptabase: https://aptabase.com/

---

## 12. Maps and venues inside terminals

### Findings
- **Google Maps Platform** [secondary, official docs]
  - Since **1 Mar 2025**, the $200 credit is replaced by **free usage per SKU**: Essentials 10k, Pro 5k, Enterprise 1k events per month.
  - Places API (New): Place Details Pro and Text Search Pro have 5k free.
  - Licence: you may cache only `place_id` long-term. Most Places content can't be stored or re-used outside Google maps [from memory: check the Maps ToS].
  - Google Maps has indoor floor plans for some airports [uncertain for DEL T3].
- **Mapbox** [verified page]: mobile Maps SDK is MAU-based with a free tier [uncertain: 25k MAU]. Search and geocoding have free tiers, then per-request pricing.
- **Mappedin** [verified]: indoor mapping as a **subscription priced by building square footage**, for airports, malls and others. Plans are monthly, annual or multi-year, sold through sales. Airports are typically mapped by Mappedin or the venue operator. Needs a deal with DIAL or a reseller.
- **Situm**: indoor positioning (BLE and Wi-Fi) and maps. Quoted [page unreachable today].
- **Airport operator** (DIAL/GMR): has its own app and wayfinding. A partnership could provide venue lists and maps [uncertain].

### Recommendation for Hopover
- **Don't license indoor maps for the MVP.** Venues are a **small curated list of partner cafes** in T3.
- Enter them in the Next.js admin with:
  - name
  - airside or landside
  - level
  - nearest gate range (e.g. "Near gates 41–48")
  - a photo
  - a PostGIS point
- Show a **static annotated T3 diagram** (your own drawing), or a simple list plus a "near gate X" hint, instead of turn-by-turn directions.
- Optional: a Google or Mapbox map with the terminal outline and cafe pins, staying inside the free tiers.
- Revisit Mappedin, Situm or a DIAL partnership when you expand to several airports.

### Sources
- Google Maps March 2025 changes: https://developers.google.com/maps/billing-and-pricing/march-2025
- Google Maps billing FAQ: https://developers.google.com/maps/billing-and-pricing/faq
- Mapbox pricing: https://www.mapbox.com/pricing
- Mappedin pricing: https://www.mappedin.com/pricing/
- Situm: https://situm.com/

---

## Open items to verify before building
1. **Twilio Verify in India**: does it use pre-registered DLT templates?
2. **Exact INR rates**: WhatsApp authentication rate for India (Meta CSV).
3. **Flight data**: gate and terminal completeness for DEL in AeroDataBox vs AeroAPI (test about 50 flights).
4. **Liveness on Expo**: maintenance status of the AWS Face Liveness Expo module. Fallback: HyperVerge SDK.
5. **Moderation and age tools**: PhotoDNA eligibility for an Indian startup, and Yoti or HyperVerge age-estimation pricing.
6. **IT Rules 2026 amendment**: the exact timelines for grievance disposal and NCII takedown (counsel).
7. **DPDP**: Third Schedule thresholds, and whether DPDP Rule 6 or 8 one-year log retention applies to all processing.
8. **Supabase read replicas**: confirm the minimum compute size.

---

## Recommended vendor shortlist

| Need | MVP choice | Alternative | Why |
|---|---|---|---|
| Backend DB, Auth, Storage, Realtime | **Supabase Pro, `ap-south-1` Mumbai** | Self-hosted Postgres + NestJS, or AWS Aurora (exit path) | PostGIS, RLS, Realtime Broadcast, pgmq and cron in one place. India region. About $25–60/month at pilot. |
| Chat realtime | **Supabase Broadcast** (triggers + private channels) + Postgres messages | Stream Chat ($399+/month) | 1:1 chat is simple. Avoids per-MAU fees and keeps moderation data in one database. |
| Background jobs and schedules | **Supabase Queues (pgmq) + Cron + Edge Functions** | Separate worker on Fly.io or Cloud Run (image and ML jobs) | No new infrastructure. Watch the 2 s CPU cap. |
| Phone OTP (India) | **MSG91 via Supabase Send SMS Hook** + own DLT registration, with a WhatsApp OTP option | Twilio Verify ($0.05 + SMS, Fraud Guard), the global default later | Cheapest India route that meets DLT. Twilio for global reach and pumping protection. |
| OTP abuse protection | **App Attest / Play Integrity + rate limits + +91-only geo-permission** | Twilio Fraud Guard | SMS pumping is the main cost risk. |
| Selfie liveness | **AWS Rekognition Face Liveness (Mumbai) + CompareFaces** | HyperVerge (India), Persona | About $0.016 per user. Same AWS account as moderation. **Risk: Expo needs a native module.** |
| Age assurance (18+) | **DOB + face age estimation (Yoti or HyperVerge), with ID-check escalation (Veriff or HyperVerge)** | Aadhaar or DigiLocker (not for MVP) | Keeps children out, so DPDP parental consent isn't triggered. Aadhaar needs MeitY or UIDAI approval. |
| Image moderation | **AWS Rekognition DetectModerationLabels** | Hive ($3 per 1,000), Sightengine | About $0.001 per image, same AWS account. Hive is stronger on CSAM and nudity edge cases. |
| CSAM hash matching | **PhotoDNA (apply)**, or Hive or Thorn Safer | Cloudflare CSAM Scanning Tool | Required by the Play CSAE policy. India POCSO reporting runbook. |
| Flight status | **AeroDataBox** (from about $19/month direct) | FlightAware AeroAPI Standard ($100/month minimum), Cirium or OAG at scale | Cheap. Gives terminal, gate and delay. Allows commercial use. |
| Boarding-pass scan | **On-device barcode scan (expo-camera or VisionCamera) + own BCBP parser** | Scanbot or Dynamsoft SDK (paid) | Free and private. Drop the PNR. Boarding time isn't in the barcode. |
| Airport reference and geofence | **OurAirports (public domain) + own PostGIS polygons + tz from coordinates** | OSM ODbL terminal outlines (reference only) | Clean licensing and precise control of check-in zones. |
| Venues and maps | **Curated partner venues in the admin + static T3 diagram** | Google Places (5–10k free per SKU), Mapbox, Mappedin indoor (later) | Few venues at pilot. Indoor map licences cost money and need DIAL's involvement. |
| Push | **Expo Push Service** (free, 600/s) on your own FCM and APNs keys | Direct FCM and APNs, OneSignal | Free and works natively with Expo. |
| Builds and OTA | **Expo Starter $19/month** → Production $199/month | Local or GitHub Actions builds | Fast iOS builds without a Mac fleet. |
| Errors and performance | **Sentry Team (~$26/month)** | PostHog error tracking | Mature React Native and Expo support. |
| Product analytics | **PostHog Cloud EU** (1M events free) | Aptabase, self-hosted PostHog in Mumbai | Feature flags and experiments included. Privacy controls. |
| Compliance owners | **Grievance Officer + DPO contact (India)**, CSAE page, child-safety contact | Outsourced DPO service | Required by IT Rules 2021, DPDP and Google Play. |
