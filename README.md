# Hopover

Meet travellers in the same airport terminal, for dating or networking, before you board. Pilot: Delhi IGI Terminal 3.

## What is where

| Folder | What it holds |
|---|---|
| `apps/mobile` | Traveller app (Expo, React Native, Expo Router) |
| `packages/domain` | Pure rules shared by app and server (free-time labels, overlap, meetup timing), with tests |
| `supabase/migrations` | Database schema and API functions (Postgres 17 + PostGIS) |
| `supabase/tests` | Scenario test run against a throwaway Supabase Postgres in Docker |
| `docs` | System design (01–10), backlog, legal drafts, research, design page |
| `prototype` | The clickable demo app (PWA) deployed to hopover-app.vercel.app |

Planned next (see `docs/07-repo-and-delivery.md`): `apps/partner`, `apps/admin`, `apps/web`, `packages/contracts`, `packages/bcbp`, `supabase/functions`.

## Needs

Node 22+, pnpm 11, Docker (for database tests), Xcode with an iOS simulator for the app.

## Commands

```bash
pnpm install
```

```bash
pnpm check:agent
```

```bash
pnpm db:test
```

```bash
cd apps/mobile && npx @expo/agent-cli dev --ios
```

`check:agent` runs type checks and unit tests in every package. `db:test` builds the schema in a throwaway Docker database and runs every file in `supabase/tests`.

## Try the app without going to an airport

1. Start the local backend (Docker): `supabase start`. It loads the migrations and four test travellers.
2. Make a test airport around any point. Use a neutral spot, or put your own in a git-ignored `.env.local` as `TEST_AIRPORT_LAT` / `TEST_AIRPORT_LNG`; never commit real coordinates:

```bash
pnpm test-airport --lat 28.6129 --lng 77.2295
```

3. Copy `apps/mobile/.env.example` to `apps/mobile/.env.local` and paste the publishable key from `supabase status`.
4. Run the app on the simulator, set the simulator's location inside the test airport (Features → Location → Custom Location), and sign in with **+91 90000 00001** and code **123456** (also 0002 to 0004). These four are ready-made travellers; **0005 to 0008** have no account, so they go through sign-up from the start (name, birthday, intent, photos, prompts, networking, house rules).

The test airport is a 500 m square with zones A and B (domestic) and C and D (international), 12 gates and 5 cafés. Remove it with `pnpm test-airport --remove`.

To have people in the discovery deck, put the four ready-made travellers live at the test airport, with photos and prompts:

```bash
pnpm test-people            # all four live (Mila, Ryan, Asha, Kabir)
pnpm test-people --skip 1   # leave 0001 out, to sign in as Mila and check in yourself
pnpm test-people --watch    # keep their location checks fresh (the deck needs one from the last 20 minutes)
pnpm test-people --remove   # end their trips
```

Mila (0001) sees Ryan and Kabir in Dating, and Kabir and Asha in Networking. The photos are stock images from `prototype/app/img`. `bash supabase/scripts/api-smoke.sh <lat> <lng>` checks sign-in and check-in through the API without the app.

## Rules

- The app talks to the database only through `api.*` functions; never read tables directly.
- No coordinates or distances ever reach another user: zones only.
- Rules that exist in both TypeScript and SQL (for example the free-time label) must match; tests cover both.
- Synthetic data only in seeds and tests.
