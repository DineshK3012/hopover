# Hopover · 04 · Data model

Status: v1 · tested on Supabase Postgres 17.11 + PostGIS (local container, 15 Dec 2026).
Files: `db/0001_schema.sql` (53 tables, 8 schemas), `db/0002_api.sql` (core RPCs), `db/test_scenario.sql` (end-to-end test, passes).

## 1. Principles
1. **One Postgres, many schemas.** Tables live in private schemas; the mobile app can only call functions in `api`. No table is directly readable by clients, so there is no "list every profile" endpoint to scrape.
2. **Identity ≠ persona.** `core.accounts` (one per human) holds private facts; `core.profiles` (one per account per intent) holds what others see. Dating and Networking never share a row.
3. **Sessions are first-class and expire.** Discovery reads only `trip.sessions` rows that are active, fresh (verified < 20 min ago) and before `free_until`. Cleanup jobs are a convenience, not a correctness requirement.
4. **Travel data is quarantined.** `trip.travel_private` holds flight/boarding fields with a `purge_after`; nothing else references flight numbers.
5. **Pairs are canonical.** Matches store `account_lo < account_hi`; block, accept and message take an advisory lock on the pair so a block can never race a message.
6. **Append-only where money or safety is involved.** `finance.ledger`, `core.consents`, `safety.actions`, `ops.audit_events`.
7. **Side effects through an outbox.** Every push, email, partner callback or delayed job is a row in `ops.outbox` written in the same transaction, then drained by workers (pgmq queue / cron).

## 2. Schemas and tables
| Schema | Tables | Notes |
|---|---|---|
| core | accounts, profiles, profile_media, prompt_catalogue, profile_prompts, experience, consents, devices, settings | adult check (18+) as a constraint; `phone_e164_hash` and `device_hash` for ban evasion |
| geo | airports, terminals, zones, walk_times, venues, venue_hours, venue_closures, help_desks | PostGIS geofences (GiST); zones carry side + domestic/international area; curated by Operations; venues may link to a partner |
| trip | sessions, travel_private, planned_departures | one live session per account (partial unique index); discovery covering index |
| social | blocks, swipes, likes, matches, match_reads, messages, meetups, meetup_checkins, contact_exchanges | likes tied to the exact item+version; messages keyed (match_id, seq) |
| safety | verifications, reports, cases, actions, ban_list, registration_archive, removed_content, grievances | evidence outlives a deleted account; retain_until 180 days; complaint deadlines set by trigger; no face data |
| partner | partners, partner_users, offers, offer_venues, vouchers, redemptions | one redemption per voucher (unique); voucher secret never leaves server |
| finance | ledger, invoices, referral_clicks, referral_conversions | ledger unique (source, source_id) = idempotent posting |
| ops | staff, audit_events, outbox, notifications, feature_flags, data_requests | staff roles enum; outbox partial index on ready rows |

### Planned airport-data additions (28 Dec 2026, see research/research-airport-data.md)
| Table | Change |
|---|---|
| `geo.airports` | `ourairports_id`, `source`, `verified_at` |
| `geo.terminals` | `source`, `verified_at`, `confidence_m` |
| `geo.zones` | `pier`, `valid_from`, `valid_to` (Pier C changed to international) |
| `geo.levels` (new) | floor number, name, outline (IMDF level) |
| `geo.gates` (new) | gate number, pier, zone, optional point |
| `geo.amenities` (new, replaces `help_desks`) | toilet, help desk, police, medical, prayer, smoking, lounge |
| `geo.data_sources` (new) | source, licence, attribution, fetched date |

Our own geofences stay separate from any OSM-derived layer, which is shown with "© OpenStreetMap contributors".

## 3. Entity relationships (core path)
```
auth.users 1─1 core.accounts 1─2 core.profiles 1─6 profile_media
                    │                 └─3 profile_prompts ─ prompt_catalogue
                    ├─* trip.sessions ─1 trip.travel_private
                    │        └─ zone → geo.zones → geo.terminals → geo.airports
                    ├─* social.blocks (both directions)
profiles ─* social.likes *─ profiles        (from → to, per intent)
accounts (lo,hi) ─1 social.matches ─* messages
                              └─* meetups ─ geo.venues ─ partner.partners
                                     └─0..1 partner.vouchers ─0..1 partner.redemptions ─1 finance.ledger
accounts ─* safety.reports ─ safety.cases ─* safety.actions
```

## 4. State machines
- **Session:** `active ⇄ hidden → ended | expired` (expired = server time passed free_until / hard cap / stale verification).
- **Like:** `pending → matched | passed | expired | withdrawn` (withdrawn on block).
- **Match:** `active → unmatched | blocked | closed`.
- **Meetup:** `proposed (vN) → confirmed → completed | cancelled | expired`; any edit creates v(N+1) and clears acceptance.
- **Voucher:** `issued → redeemed | voided | expired`; redemption can be voided by staff within 10 min (ledger reversal row).
- **Offer:** `draft → pending_review → live ⇄ paused → ended`, or `rejected`.
- **Case:** `open → in_review → actioned | dismissed | escalated`.

## 5. Key indexes
| Index | Serves |
|---|---|
| `sessions_discovery (terminal_id, side, pax_area, state, free_until) include (account_id, zone_id, live_intents)` | the deck query, index-only |
| `one_live_session` partial unique on account where state in (active, hidden) | one trip at a time |
| `likes_inbox (to_profile, state, created_at desc)` | Likes tab |
| `matches (account_lo, state)` + `(account_hi, state)` | Chats list |
| `messages PK (match_id, seq)` + unique (match_id, sender_id, client_id) | ordered fetch-since + idempotent send |
| `blocks (blocked_id, blocker_id)` + PK | both-direction block check |
| GiST on airports/terminals geofence | check-in containment |
| `outbox_ready (available_at) where done_at is null` | worker polling |

## 6. Retention
| Data | Kept | Then |
|---|---|---|
| Exact coordinates | not stored (request memory only) | — |
| travel_private | until trip end + 24 h | hard delete |
| sessions | 90 days (aggregates kept) | delete rows, keep counts |
| boarding-pass image / barcode | never leaves device | — |
| selfie frames | vendor deletes after check; we keep result only | — |
| profiles, chats | until unmatch/block/deletion | deleted within 30 days of account deletion |
| registration details (name, phone, email, birth date) | 180 days after the account closes, encrypted and locked (IT Rules 3(1)(h)) | delete |
| reports, evidence, removed content | 180 days, and until the case is closed (IT Rules 3(1)(g)); longer under legal hold | delete |
| processing logs | at least 1 year (DPDP Rule 8(3), scope for the lawyer) | delete |
| ban_list hashes | 3 years | delete |
| ledger, invoices | 8 years (Indian tax records) | archive |
| audit_events | 2 years | archive |

## 7. Scale path for data
- **Now (pilot → ~50 k DAU):** single Supabase Postgres (Mumbai), PgBouncer/Supavisor pooling, one read replica for admin/analytics.
- **Messages > ~100 M rows:** partition `social.messages` by hash(match_id) (16 partitions) or move bodies to a wide-column store; keep `matches.last_seq` in Postgres.
- **Multi-region:** one Supabase project per region (IN, EU, ME), a thin global directory mapping account → home region; discovery at a foreign airport is served by that airport's region via a server-to-server call returning only safe projections.
- **Analytics:** nightly export of de-identified aggregates to a warehouse (BigQuery/ClickHouse) — never raw messages or travel data.

## 8. Tested behaviours (supabase/tests/scenario.sql)
| # | Check | Result |
|---|---|---|
| 1 | Account with a 17-year-old birth date | rejected by constraint |
| 2 | Check-in from Mumbai coordinates for DEL | `outside_airport` |
| 3 | Two travellers check in at DEL T3 Zone B | sessions created |
| 4 | Discovery returns name, age, zone, overlap, "~1 h" — no ids, flight, distance | ✓ |
| 5 | Like → pending; like back → exactly one match | ✓ |
| 6 | Same client message id sent twice | one row, seq 1 both times |
| 7 | Meetup accepted at a partner venue | voucher issued |
| 8 | Cashier redeems on ₹600 bill | ₹90 off, ₹20 fee posted to ledger |
| 9 | Second redemption | `voucher_redeemed` |
| 10 | Block, then the other person sends a message | `chat_closed`; vanishes from discovery |
| 11 | Client reads trip.travel_private directly | permission denied |
| 12 | Report that someone uses my photos | photos hidden at once, urgent case due in 1 h |
| 13 | Reported person deletes the account | profile and chat gone; report kept; registration details locked 180 days |
| 14 | Retention job runs after the period | archive erased; a report stays while its case is open, then goes |
| 15 | Complaint deadlines | 2 h, 36 h and 7 days set automatically |
| 16 | App tries to close an account directly | permission denied |
