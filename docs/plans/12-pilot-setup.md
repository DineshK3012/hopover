# Plan: get Hopover onto your phone at Delhi T3

Status: **started 31 Dec 2026**, with the recommended answers (Android first; test sign-in codes; the OpenStreetMap outline marked unverified). Done in the repo: DEL T3 data, pilot testers, the staging build profile, the runbook (`docs/pilot/staging-setup.md`) and the field-test checklist (`docs/pilot/field-test-checklist.md`). Waiting on you: the staging Supabase project and an Expo account; then I push, deploy and build. The first field tester flies on **9 Jan 2027** with an **Android** phone, so the staging backend and an Android build must be ready a few days before that; the iPhone path is decided later. Goal: on your next trip through DEL T3, you (and one or two test friends) can install Hopover on a real phone, sign in, check in airside, see each other, chat, plan a meetup, and file a test report that the staff console picks up.

Some steps need **you**, because they create accounts, accept terms or involve your own phone number and payment. Those are marked **You**. Everything else I do.

## 1. What's needed

| Piece | Why | Who |
|---|---|---|
| **DEL T3 map data** | Check-in only works inside a terminal we have drawn. Today only the test airport near your home exists. | Me |
| **A hosted backend (staging)** | Your phone can't reach your Mac's local Supabase from the airport. | You create the project, I set it up |
| **The share page and staff console online** | So a trusted contact can open a share link, and the console works away from your Mac. | Me (Vercel, your `dinesh-2701` scope) |
| **An installable app** | Expo Go can't run on your phone with our own app ID, and location in the background, the camera and push need a real build. | You sign in to Expo and Apple or Google, I configure the build |
| **A field-test checklist** | What to try and note at T3, especially how good GPS is inside the building (spike HOP-002). | Me |

## 2. Design

### DEL T3 data (migration + a script)
- **Terminal outline:** from OpenStreetMap's T3 building outline, kept in its own layer with the "© OpenStreetMap contributors" credit, as our data rules say (docs/research/research-airport-data.md). It's marked *unverified*, with a wider GPS margin, until it's checked on site. **See question 4.**
- **Zones:** landside, airside domestic and airside international, with the piers and gate ranges from the DIAL / AAI terminal maps, also marked unverified.
- **Venues:** none at first. Meetups need venues, so you add a few real cafés you see after security from the staff console's venues editor while you're there, or I add the ones you note down.
- `is_live` stays off for everyone except test accounts until the data is checked. Test accounts can check in at DEL.

### Staging backend
- **You:** create a free Supabase project called `hopover-staging`, region **Mumbai (ap-south-1)**, and run `supabase login` once on your Mac.
- **Me:** link the repo to it, push all migrations, create the photo bucket, and switch on authenticator MFA and the `staff` schema, as in `config.toml`.
- **Sign-in codes by SMS:** sending real SMS in India needs an MSG91 account with DLT registration, which takes days. Until then, Supabase's **test phone numbers** give fixed codes for listed numbers. **You** add your own number (and your friends') with a code in the Supabase dashboard, because those are your personal numbers. **See question 3.**
- **The scheduled jobs** (lift suspensions, erase closed accounts) run with Supabase's scheduler (pg_cron). The erase job's encryption key goes into Supabase Vault (**you** set it, I give the exact step).

### Web: share page and staff console
- Deploy `apps/web` and `apps/admin` to Vercel under your `dinesh-2701` scope, as `hopover-share-staging` and `hopover-admin-staging`, with the staging Supabase URL and publishable key (no secrets).
- The admin console stays unlisted (noindex). Staff are added with a staging version of `pnpm add-staff`.

### The installable app
- An `eas.json` with a **development** build for testers (it also lets me push fixes to your phone without a rebuild) and a **staging** build profile.
- App IDs per environment: `app.hopover.staging` (separate from the store app later), pointed at the staging backend.
- **iPhone:** installing outside the App Store needs an **Apple Developer Program** membership (US$99/year). With it, testers install through TestFlight or an install link. Without it, I can install it on **your** iPhone from your Mac through Xcode with your free Apple ID, but it must be re-installed every 7 days, and only on your phone.
- **Android:** an APK from Expo's build service (free tier), installed from a link. Any number of testers.
- **You:** create a free Expo account and run `eas login`; for iPhone, sign in with your Apple ID when the build asks.
- Push notifications need the paid Apple account on iPhone (Android works on the free tier). The selfie check stays off until the vendor is chosen.

### Field-test checklist (a short doc for your trip)
- Before security: check-in should say you're not airside yet.
- After security: check in, see the zone, see your test friend, like, match, chat, propose a meetup at a café you added.
- Note GPS accuracy at a few spots (the app shows it in the check-in screen) and whether the terminal edge feels right.
- File a test report and see it in the staff console on your laptop.
- Hide me, Emergency screen (no call), share meetup link to your own WhatsApp.

## 3. Left out, and why
- **Production environment and app stores:** after the field test, with legal pages approved.
- **Real SMS (MSG91 + DLT):** started now, but it takes days; test numbers cover the trip.
- **Selfie check, photo moderation vendor:** separate choices with costs.
- **Perks and partners:** next after the field test.

## 4. How it will be checked
- `pnpm db:test` for the DEL data (zones, sides, areas, nothing live for normal accounts).
- Migrations pushed to staging; the API smoke script (`supabase/scripts/api-smoke.sh`) run against staging with a test number.
- The development build installed on your phone (or the simulator first), signing in against staging, and a check-in at the test airport near home before the trip.

## 5. Questions
1. **Which phone do you travel with:** iPhone or Android? (It decides the build path.)
2. **iPhone only:** join the Apple Developer Program (US$99/year, needed for TestFlight and for friends to install), or use free 7-day installs on your phone only?
3. **Sign-in for the trip:** fixed test codes for a few numbers you list in the dashboard, while MSG91 is set up in parallel? (Recommended: yes.)
4. **T3 outline:** start from OpenStreetMap's outline (with its credit), marked unverified until checked on site? (Recommended: yes; drawing it ourselves from satellite images can follow.)
