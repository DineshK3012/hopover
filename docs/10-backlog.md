# Hopover · 10 · Backlog and sprint plan

Status: v1 · 15 Dec 2026. The stories themselves (107, with acceptance criteria) live in the Notion database "10 · Hopover backlog" and in `backlog/backlog.csv`; `backlog/backlog.py` is the source that generates both.

## 1. Sizing and capacity
- **Estimates** are story points on a Fibonacci scale (1, 2, 3, 5, 8). 1 point ≈ half a day for one engineer, including tests and review. Anything above 8 is split.
- **Team** (from 07 §6): 2 mobile, 1 backend, 1 web (partner + admin), 0.5 QA, shared infra/ops.
- **Capacity per 2-week sprint:** mobile ~22, backend ~11, web ~11, QA/infra/ops ~5 → about 45–50 points. The first two sprints are lighter while the team sets up.
- **Total:** 372 points, of which 316 are Must. 11 points are parked "After pilot".

## 2. Epics
| Epic | Stories | Points | Must points |
|---|---|---|---|
| E00 · Spike | 9 | 30 | 30 |
| E01 · Platform foundation | 9 | 36 | 29 |
| E02 · Accounts and onboarding | 13 | 45 | 37 |
| E03 · Check-in and trip | 9 | 30 | 27 |
| E04 · Discovery | 5 | 19 | 13 |
| E05 · Likes and matches | 4 | 11 | 11 |
| E06 · Chat | 5 | 20 | 11 |
| E07 · Meetups | 4 | 13 | 13 |
| E08 · Safety | 8 | 24 | 24 |
| E09 · Notifications | 2 | 8 | 5 |
| E10 · Privacy and account | 7 | 21 | 21 |
| E11 · Perks and vouchers | 5 | 18 | 15 |
| E12 · Partner portal | 8 | 28 | 23 |
| E13 · Admin console | 7 | 30 | 27 |
| E14 · Finance | 4 | 13 | 7 |
| E15 · Hardening and launch | 8 | 26 | 23 |

## 3. Sprint plan
| Sprint | Weeks | Points | Goal (what is demoable at the end) |
|---|---|---|---|
| Spike | 3–5 | 30 | Nine risks measured at DEL T3; go / fallback decided for each (page 08) |
| Sprint 1 | 6–7 | 24 | Monorepo, CI, three environments, schema + core RPCs migrated, native UI kit and icons |
| Sprint 2 | 8–9 | 40 | Sign-in by OTP / Apple / Google, birthday gate, intent, permissions, pass scanning, session expiry, pgTAP suite, staff SSO + MFA |
| Sprint 3 | 10–11 | 38 | Full profile set-up (photos with moderation, prompts, networking, selfie), check-in to T3 with zones, flight entry, free-time window, complaints queue |
| Sprint 4 | 12–13 | 42 | Discovery deck, profile detail, likes, block, push worker, CSAM hashing, trip pass, zone change, venues editor, meetup share page |
| Sprint 5 | 14–15 | 43 | Matches, likes inbox, chat end to end, reports, ranking rules, moderation queue and case view, instant hiding of reported photos, legal archive, partner sign-in |
| Sprint 6 | 16–17 | 46 | Meetups with safety check-in, perks and vouchers, partner onboarding and offer builder, ledger, support lookup, auto-hide |
| Sprint 7 | 18–19 | 47 | Counter redemption and voids, redemptions log, voucher redeemed, emergency share, data export and deletion, settings, rules reminder, filters, offer review, device E2E |
| Sprint 8 | 20–21 | 51 | Hardening: load and pen tests, accessibility, invoices with GST, partner and admin dashboards, privacy centre, chat polish, legal pages, web account deletion and store submissions, runbooks, T3 rehearsal |
| Pilot | 22–29 | — | DEL T3 domestic airside, invited users, 5–10 partner venues |

This moves the pilot start from week 21 to week 22 (07 §5 updated) so hardening gets a full sprint.

## 4. Critical path and dependencies
1. Spike results → choice of scanner and liveness vendor (HOP-001, 004) before Sprint 2–3 mobile work.
2. Schema migration (HOP-012) → every backend story.
3. Check-in (HOP-040) → discovery (HOP-050) → likes (HOP-060) → match (HOP-063) → chat (HOP-070) → meetups (HOP-080) → vouchers (HOP-121, 122) → counter redemption (HOP-133) → invoices (HOP-151).
4. Staff SSO (HOP-140) → moderation (HOP-141), venues editor (HOP-142), offer review (HOP-143).
5. Venues editor with real DEL T3 data (HOP-142) must be filled before the Sprint 6 meetup demo.
6. Outside the team: DLT registration (needed by Sprint 2), Apple developer account (Spike), partner agreements with 5 venues (by Sprint 6), legal texts (by Sprint 8), CA opinion on GST (before HOP-151).

## 5. Definition of ready
A story enters a sprint only if it has: a user story, testable acceptance criteria, an estimate, linked requirement and screen, dependencies done or in the same sprint, and no open founder decision blocking it (D1–D10).

## 6. Definition of done
- Code reviewed and merged; CI green (types, lint, unit, pgTAP).
- Acceptance criteria demonstrated on a real iOS and Android device (mobile) or in staging (web).
- Works in light and dark themes, at the smallest supported phone size, with large text.
- No personal data in logs; new tables and functions have deny-path tests.
- Analytics events and error tracking added where the story needs them.
- Kit, docs and Notion updated if behaviour or design changed.

## 7. Working agreements
Two-week sprints (planning Monday, demo + retro Friday of week 2), daily 15-minute stand-up, backlog refinement mid-sprint for the next sprint, Status flow Backlog → Ready → In progress → In review → Done, and story IDs (HOP-xxx) in branch names and commit messages.
