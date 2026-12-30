# Hopover · 07 · Repository, environments and delivery plan

## 1. Monorepo layout (pnpm workspaces + Turborepo)
```
hopover/
├─ apps/
│  ├─ mobile/                 Expo (React Native) traveller app, iOS + Android
│  │  ├─ app/                 Expo Router routes: (onboarding) (trip) (tabs)/here|likes|chats|you, chat/[id], meetup/[id]
│  │  ├─ features/            onboarding, checkin, scan, discovery, likes, chat, meetups, vouchers, safety, privacy, settings
│  │  ├─ native/              config plugins: barcode (VisionCamera code scanner), liveness SDK, FLAG_SECURE
│  │  └─ i18n/                en, hi (pilot); ta, bn, mr, te later
│  ├─ partner/                Next.js partner portal + counter "Redeem" PWA (scanner via camera)
│  ├─ admin/                  Next.js staff console: moderation, support, airports/venues, partners, finance, flags
│  └─ web/                    Next.js marketing site, legal pages, account deletion page, /m/[token] meetup share page, partner sign-up
├─ packages/
│  ├─ contracts/              Zod schemas for every RPC/Edge call + generated Supabase DB types
│  ├─ domain/                 pure TS rules: availability overlap, labels (~45 min), meetup eligibility, ranking weights, voucher TOTP
│  ├─ design-tokens/          colors (dark/light), type scale, spacing, radius, motion — from the Hopover kit
│  ├─ ui-native/              React Native components (cards, sheets, tab bar, calendar, icons "Gate" set)
│  ├─ ui-web/                 shadcn/ui-based components for partner/admin
│  ├─ bcbp/                   IATA BCBP parser with field allow-list (+ fixtures)
│  ├─ api-client/             typed wrappers (TanStack Query hooks) over supabase-js
│  ├─ config/                 eslint, tsconfig, prettier, tailwind presets
│  └─ testing/                synthetic people, airports (DEL T3 fixture), scenario builders
├─ supabase/
│  ├─ migrations/             0001_schema.sql, 0002_api.sql, … (expand/migrate/contract)
│  ├─ functions/              checkin, flight-lookup, media-process, verify-selfie, share-meetup, push-worker,
│  │                          export-builder, deletion-saga, wh-liveness, wh-referral, wh-sms, invoice-run
│  ├─ tests/                  pgTAP: RLS, RPC rules, race tests (parallel accept/block)
│  └─ seed/                   synthetic only (never prod data)
├─ workers/media/             Node + sharp container: EXIF strip, resize, moderation + hash calls
├─ infra/                     Terraform: Supabase projects, Vercel projects, DNS, Sentry, PostHog, buckets
├─ docs/                      these design docs, ADRs, runbooks (incident, safety, CSAM, breach)
└─ .github/workflows/         ci.yml, mobile-build.yml, db-migrate.yml, web-deploy.yml
```
Rules: apps depend on packages, never on each other; `domain` has no IO; generated types are committed and checked in CI; demo/fixture code is excluded from production bundles.

## 2. Environments
| Env | Supabase project | Mobile | Web apps | Data |
|---|---|---|---|---|
| local | supabase CLI (Docker) | Expo dev client | `next dev` | seed |
| dev | hopover-dev | EAS internal channel `dev` | Vercel preview | synthetic |
| staging | hopover-staging | TestFlight / Play internal `staging` | staging.* domains | synthetic + field-test accounts |
| prod | hopover-prod (Mumbai) | App Store / Play `production` | app domains | real |
Secrets per env in Supabase Vault / Vercel env; no prod credentials in preview builds; separate OAuth clients and buckets per env.

## 3. CI/CD
- **PR:** typecheck, lint, unit (Vitest), pgTAP on a fresh local DB, contract drift check, RN component tests, Playwright for partner/admin, build. Required to merge.
  - Today (`.github/workflows/checks.yml`): `pnpm check:agent` (typecheck + unit), `pnpm lint`, and `supabase/tests/run.sh` (every migration and test file on the Supabase Postgres image). The rest is added as those parts exist.
- **Main → dev:** migrations applied automatically; Edge Functions deployed; web previews promoted.
- **Release → staging → prod:** manual approval; migrations first (backward compatible), then functions, then web; mobile via EAS Build + store review; JS-only fixes via EAS Update on the matching runtime version, staged rollout 10 % → 50 % → 100 %.
- **Rollback:** web = Vercel instant rollback; functions = redeploy previous tag; DB = forward-fix (contract step only after two releases); mobile = EAS Update rollback.

## 4. Testing strategy
| Layer | Tool | Must cover |
|---|---|---|
| Domain rules | Vitest | overlap, labels, eligibility, ranking, voucher TOTP, BCBP parsing incl. malformed |
| Database | pgTAP + scenario SQL | every RPC happy/deny path, cross-intent leakage, blocked pair, expired session, double redeem, concurrent accept/block |
| Mobile UI | React Native Testing Library | each screen state (empty, error, offline) |
| E2E device | Maestro | install → onboarding → check-in (mock fixture) → match → chat → meetup → voucher |
| Web | Playwright | partner redeem/void, offer review, moderation actions |
| Load | k6 | 2 k concurrent in one terminal, 50 msg/s, 200 check-ins/min |
| Security | ZAP baseline, mobile MASVS checklist, pen test before launch | T1–T12 |
| Field | DEL T3 walk tests | GPS accuracy per zone, Wi-Fi loss, walk times |

## 5. Delivery phases (SDLC)
| Phase | Weeks | Output | Exit criteria |
|---|---|---|---|
| 0 · Decide | 1–2 | Founder decisions D1–D10, pilot venue LOIs, legal/tax opinions, DIAL conversation | signed-off SRS v1 |
| 1 · Spike | 3–5 | native barcode + location at T3, liveness vendor test, one RLS chat demo, push | risks retired or re-planned |
| 2 · Foundation | 6–9 | monorepo, CI, envs, migrations, auth, storage pipeline, admin skeleton with MFA/audit | pgTAP green, staging live |
| 3 · Core slice | 10–15 | onboarding → check-in → discovery → like/match → chat → meetup → block/report | Maestro E2E green on iOS + Android |
| 4 · Partners | 14–18 | venue directory, offers, vouchers, partner portal + redeem, ledger, invoices | 5 pilot venues redeeming in staging |
| 5 · Hardening | 20–21 | load, pen test, privacy review, store submissions, moderation staffing, runbooks | launch checklist complete |
| 6 · Pilot | 22–29 | DEL T3 domestic airside, peak hours, invited users | KPIs below |
| 7 · Expand | 30+ | BOM/BLR, travel referrals, prepaid deals, POS | per-airport go/no-go |

Sprint-level plan and the 107 stories: see 10 · Backlog and sprint plan.

## 6. Team (pilot)
2 mobile/full-stack (RN + TS), 1 backend/data (Postgres, Edge), 1 web (partner/admin, shared), 0.5 design, 0.5 QA, 1 partnerships/ops, 2 part-time moderators during pilot hours plus someone on call day and night (2-hour legal limit), privacy counsel on retainer.

## 7. Pilot KPIs
Verified overlapping travellers per hour per zone; % sessions with ≥ 1 mutual match; time to first match; meetups per 100 matches; safety reports per 1 k meetups; time to moderation action; voucher redemption rate; partner fee per meetup; D7 retention of repeat flyers; crash-free sessions ≥ 99.5 %.

## 8. Cost model (approximate, pilot scale, prices seen Dec 2026)
| Item | Basis | Rough monthly |
|---|---|---|
| Supabase Pro (Mumbai) + compute add-on (+ replica later) | 1 prod, 2 small non-prod | US$60–250 |
| Media/ML worker container (Cloud Run / Fly) | image resize, hashing | US$5–30 |
| Vercel Pro (3 web apps) | 1–3 seats | US$20–60 |
| EAS (builds/updates) | Starter → Production plan | US$19–199 |
| Sentry Team + PostHog EU | low volume | US$26–80 |
| SMS OTP (India, DLT, MSG91) | ~₹0.2 per SMS × 20 k | ~₹4 k |
| Liveness (AWS Rekognition Face Liveness) | ~US$0.015 per check | ~US$15 per 1 k verifications |
| Image moderation (Rekognition) | ~US$0.001 per image | ~US$5 per 5 k photos |
| Flight schedule API (AeroDataBox) | basic tier | ~US$19+ |
| Apple + Google developer | yearly fees | ~US$10 |
Model expected users, photos, messages and peak concurrency before choosing plans; set spend alerts on every vendor.
