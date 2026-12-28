# Hopover · 02 · Research summary (competitors and similar systems)

Full notes with sources: `research/research-dating.md`, `research/research-venues.md`, `research/research-infra.md` (researched 15 Dec 2026 with agent-browser + web search; secondary or uncertain claims are tagged there).

## 1. How the big apps are built, and what we take
| App | What they built | What Hopover takes | What we avoid |
|---|---|---|---|
| Tinder | Elasticsearch "geoshards" from S2 cells balanced by load; WebSocket "Nudge" over NATS then REST re-fetch (latency 1.2 s → ~300 ms); TAG gateway; ~200 services on Kubernetes; FaceTec liveness | Partition by place (our shard = terminal); nudge-then-fetch realtime; mandatory liveness | Microservices, custom gateway and Kubernetes before scale |
| Hinge | Likes attached to a specific photo/prompt; "Most Compatible" via modified Gale–Shapley; Python monolith → Go | Item-anchored likes as icebreakers (already in our UI) | Heavy ML ranking for a 1–4 h window |
| Bumble | Separate Date/BFF/Bizz modes; open-source Private Detector (nudity blur); location leaks via floored distances (2021) and "within X km" filters (2024) | Separate pools per intent; blur images by default if images ever ship | Any distance number or fine radius filter |
| Grindr | Per-pod Hazelcast topic + presence map for chat routing; 2016 trilateration located 98 % of users within 19 m from a distance-sorted grid; 2018 data sharing to SDKs | Presence-map design if we self-host chat later | Distance-sorted lists; sensitive data to third-party SDKs |
| Happn | Location events → Pub/Sub → Cassandra/Scylla to detect crossed paths | — | Continuous background location history |
| Timeleft | Batch matching, venue revealed late, diners pay the restaurant directly | Venue revealed after both confirm; pay-the-venue model | — |
| LinkedIn Nearby / FB Nearby Friends | Opt-in proximity features withdrawn after privacy backlash | Foreground-only, coarse zones, explicit opt-in | Ambient tracking |
| Discord / WhatsApp / Slack | Cassandra → ScyllaDB; Erlang 2 M+ connections/server; channel servers on a hash ring | Proof that chat can move to a dedicated store later behind the same API | Building that now |

## 2. Venue partnerships: how the market works
- **Airport programs** (Priority Pass, DragonPass): card-linked fixed credit; staff deduct at the till; venues paid less than face value and churn out.
- **Ordering platforms** (Servy, AtYourGate): contracted by airports/concessionaires.
- **Indian dine-out** (Zomato District, EazyDiner, Swiggy Dineout): discount exists only when the bill is paid in-app — that is their fraud control; commission on net sales, offer validity locks, monthly GST invoices, TDS.
- **Global vouchers** (Groupon, Fever, Too Good To Go, ClassPass): staff scan/swipe; paid after redemption; refunds clawed back.
- **DEL T3 reality:** F&B is run by a few concessionaires under DIAL licences (TFS, SSP, Devyani; Encalm lounges; Delhi Duty Free). Deals = concessionaire HQ + DIAL approval. DigiYatra data isn't available to private apps.
- **Decision:** pilot with "discount-only, venue collects" (traveller pays the venue; Hopover invoices a commission). Pay-in-app (Razorpay Route) only in phase 2 after CA/legal review, because collecting the bill can make Hopover liable for GST on the meal (s.9(5)).
- **Ads:** labelled venue placements are acceptable; never sponsor people or match ranking.

## 3. Infrastructure findings that shaped the stack
- Supabase has a Mumbai region; Realtime Broadcast (not Postgres Changes) is the recommended path for chat; Edge Functions have a 2 s CPU / 256 MB limit and no native image libraries → media processing needs a small container worker.
- Indian SMS OTP needs DLT registration; MSG91 via Supabase's Send-SMS hook (~₹0.2/SMS); SMS pumping is the main cost risk.
- Liveness: AWS Rekognition Face Liveness (~$0.015/check, Mumbai) — React Native needs a native module (spike risk). Aadhaar/DigiLocker checks are restricted for private apps.
- CSAM must be reported to Indian police/SJPU under POCSO s.19, not only NCMEC.
- DPDP Rules 2025 are notified; most duties apply from ~May 2027; breach detail report within 72 h.
- Apple 4.3(b): dating is a saturated category — the airport mechanic must be obvious in review. Both stores require in-app account deletion and UGC controls.
- Flight data: AeroDataBox is cheap and allowed for commercial use; the boarding-pass barcode has no boarding time or gate.

## 3a. Airport data (research of 28 Dec 2026, full notes in research/research-airport-data.md)
- Nobody sells a storable map of DEL T3. We draw our own terminal and zone geofences (satellite images, AAI aerodrome charts, GPS walks on trips); OpenStreetMap is a guide in a separate, attributed layer (ODbL).
- Airport list from OurAirports (public domain) plus a timezone from coordinates. Live terminal and gate per flight from AeroDataBox, cached only.
- The T3 layout changes: Pier C turned international in Sept 2026, T2 reopened Oct 2025. Zones carry pier and start/end dates; the terminal comes from the boarding pass or flight API.
- Store in IMDF-shaped PostGIS tables (levels, gates, amenities) so DIAL or vendor maps load in later; draw with MapLibre.
- No mapping photos or video on trips (2026 reports of a filming ban at security and gates); notes and GPS readings only. DIAL is the route to official maps and venue lists.

## 4. Fifteen rules we adopt (from the research)
1. Never send coordinates or distances to clients; zones only; never sort people by distance.
2. Partition by terminal + side + domestic/international area.
3. A session is an expiring check-in; deck, likes and meetups die with it.
4. Dating and Networking are separate pools and graphs.
5. Mutual opt-in before any contact; likes anchored to an item.
6. Realtime = nudge then fetch; database is the truth; polling fallback.
7. Start as a modular monolith on managed Postgres; move chat to a dedicated store only on evidence.
8. Liveness before liking or meeting; dedupe faces of banned users.
9. No images in chat at launch; blur by default if added.
10. Hash-match every upload from day one; POCSO reporting runbook.
11. Report and block are core architecture, with evidence snapshots and SLAs.
12. Meetups only at curated public airside venues, revealed after both confirm, shared with a trusted contact, ending before boarding.
13. Rate-limit at edge and per user; device and phone reputation.
14. Minimise and expire data; no sensitive data to analytics SDKs.
15. Partners pay for offers, never for access to people or data.
