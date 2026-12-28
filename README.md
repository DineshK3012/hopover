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

`check:agent` runs type checks and unit tests in every package. `db:test` builds the schema in Docker and runs the scenario test.

## Rules

- The app talks to the database only through `api.*` functions; never read tables directly.
- No coordinates or distances ever reach another user: zones only.
- Rules that exist in both TypeScript and SQL (for example the free-time label) must match; tests cover both.
- Synthetic data only in seeds and tests.
