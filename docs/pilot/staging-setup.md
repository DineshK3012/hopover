# Staging setup for the Delhi T3 pilot

The field test on **9 Jan 2027** needs a backend your phone can reach from the airport, the share page and staff console online, and an Android app to install. Steps marked **You** create accounts, accept terms or use your own phone number, so only you can do them. I do the rest once each one is done.

Already in the repo (plan 12):
- Delhi T3 (`supabase/migrations/20270114000020_pilot_del.sql`): the OpenStreetMap outline with its credit, three zones, not live. **Pilot testers** can check in there; you mark them in the staff console (Support › the account › Pilot tester).
- A staging build profile (`apps/mobile/eas.json`) that makes an installable Android app, **Hopover Staging** (`app.hopover.staging`), next to any later store version.

## 1. Backend (Supabase)
1. **You:** create a free Supabase project called `hopover-staging`, region **South Asia (Mumbai)**. Keep the database password somewhere safe; don't send it to me.
2. **You:** on your Mac, run `supabase login` once (it opens the browser).
3. **Me:** `supabase link --project-ref <ref>`, then `supabase db push` for all migrations, then check the photo bucket, the `staff` and `api` schemas in the API settings, and authenticator MFA, as in `supabase/config.toml`.
4. **You:** in the dashboard, **Authentication › Providers › Phone**, add **test phone numbers** for you and your tester, each with a 6-digit code you choose. Real SMS needs an MSG91 account with DLT registration, which takes days; test numbers cover the trip.
5. **You:** in **SQL Editor**, give the account-closing job its archive key: `alter database postgres set app.archive_key = '<a long random string>';`. Make the string yourself and keep it private; closed accounts' details are encrypted with it.
6. **Me:** add you as staff on staging, then you mark yourself and your tester as pilot testers in the console after you've each signed in once.

## 2. Share page and staff console (Vercel, scope `dinesh-2701`)
- **Me:** deploy `apps/web` as `hopover-share-staging` and `apps/admin` as `hopover-admin-staging`, each with the staging project URL and publishable key. Both are public values; no secret keys go to Vercel.
- The console stays unlisted. Counter staff sign in at `/counter` on the console's address.

## 3. The Android app (Expo)
1. **You:** create a free account at expo.dev, then run `npx eas-cli@latest login` in `apps/mobile`.
2. **Me:** `npx eas-cli@latest init`, then put the staging URL, publishable key and share-page address in the staging profile's `env` in `eas.json` (all public), and run `npx eas-cli@latest build --profile staging --platform android`.
3. **You and your tester:** open the build's install link on your Android phones and install it. Android asks to allow installs from the browser; allow it for this one install.

## 4. Before the trip
- At home: sign in with your test number on the staging app, check in at the test airport near you, and file a test report that shows up in the staging console.
- Mark both test accounts as pilot testers.
- Then use the field-test checklist (`docs/pilot/field-test-checklist.md`) at T3.

## Not in this setup
- Production, app stores, real SMS: after the field test, with the legal pages approved.
- iPhone: decided later (it needs the Apple Developer Program for anyone but you).
- Push notifications: the inbox covers the trip; push comes with the store builds.
