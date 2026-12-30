# Plan: the full You tab, profile editing and settings

Status: **approved** (dark only, English only, PR #11 first). PR #11 merged; PR #12 built. Two PRs, because this is a big area:
- **PR #11** (`feat/you-and-profile`): the You tab, Edit profile, Profile preview, Settings.
- **PR #12** (`feat/privacy-and-account`): Privacy centre, Download my data, Pause and Delete account, Help centre.

## 1. Requirements

| Story | What it does | PR |
|---|---|---|
| HOP-030 Profile edit and preview | Change photos, prompts, basics and networking details; see exactly what others see | 11 |
| HOP-113 Settings (part) | Discovery switches, who can see me, text size, reduced motion, time format, units, log out | 11 |
| HOP-101 (part) Notification choices | Which notifications you get (likes, matches, messages, meetups, trip time) | 11 |
| HOP-110 Privacy centre and consents | What others see vs what stays private; turn each consent on or off, with history kept | 12 |
| HOP-111 Download my data | Request a copy; the screen shows Requested → Preparing → Link sent | 12 |
| HOP-112 Pause and delete account | Pause hides your profiles; delete in 2 steps (reason, then type DELETE) | 12 |
| HOP-114 (part) Help centre | Common questions by topic, contact support | 12 |

Kit boards: You, Edit-profile, Profile-preview, Settings, Notifications (preferences only), Privacy-centre, Download-data, Delete-account, Delete-confirm, Account-deleted, Help-centre.

The database already has the tables: `core.settings`, `core.consents` (append-only), `ops.data_requests`, and `is_visible` / `verified_only_visibility` on profiles. So this is mostly new `api.*` functions and screens.

## 2. Design

### PR #11: You, profile and settings

**You tab** (kit "You"), replacing today's placeholder:
- A header with your main photo, name, age and headline, plus "Profile 80%" (from `completeness`).
- **Your profiles**: Dating and Networking cards, each with what it holds and an **Edit** button.
- **Current trip**: the trip pass, or "Check in".
- Rows: Privacy centre, Safety centre, Settings, Help. Privacy centre and Help open in PR #12; until then they say "Coming soon" rather than leading nowhere.

**Edit profile** (`/profile/edit?intent=dating|networking`):
- Edit and Preview tabs at the top.
- **Photos**: add, remove and reorder (up to 6), using the onboarding photo code.
- **Prompts**: change answers or swap prompts (up to 3), using the onboarding prompt picker.
- **Basics**: headline, home city, languages; for Dating also who you want to see and the age range; for Networking role, industry, company and "open to".
- Each section saves on its own and shows "Saved". New `api.save_basics`; the existing `save_prompts`, `add_photo`, `remove_photo` and `save_networking` are reused. New `api.reorder_photos`.

**Profile preview**: your own card through the same `profile_card` function others use, so it's exactly what they see. Below it: "Gate, seat and flight are never shown."

**Settings** (`/settings`):
- **Account**: masked phone number, verification status (selfie, phone).
- **Discovery**: Show me in Dating, Show me in Networking, Who can see me (everyone in my zone / verified only), Preview my profile, Blocked people.
- **Notifications**: one switch per kind, saved in `core.settings.notify`. The real push sending comes with the native build.
- **Appearance**: reduced motion, and time format (24 h / 12 h) used by `lib/time.ts`. Text size follows the phone's own setting, and units were left out because the app shows no distances yet.
- **About**: app version. Terms and Privacy links are left out until a lawyer approves them.
- **Log out**, and **Delete account** (which opens PR #12's flow; until then it isn't shown).
- New `api.my_settings` / `api.save_settings`, `api.set_visible(intent, on)` and `api.set_verified_only(on)`. Discovery respects both switches, with tests. Hiding a profile also takes that mode off your current trip (and showing it puts it back), and you can't send likes from a hidden profile.

### PR #12: privacy and your account

**Privacy centre** (kit): two lists, "Others see" (first name, age, photos, zone, time range) and "Stays private" (gate and seat, flight number, exact time, last name, phone). Then a switch per consent with a one-line reason. Location for check-in is required, so it's shown but locked. Each change appends to `core.consents` (`api.set_consent`); `api.my_consents` reads the latest state.

**Download my data**: what's included, then "Request my data". `api.request_export` adds a row to `ops.data_requests`, one open request at a time, and the screen shows its state. **Building the zip and emailing the link is a server job for when hosted Supabase exists**, so until then the request stays at "Requested".

**Pause account**: hides both profiles and ends discovery; matches and chats stay. Coming back turns them on again.

**Delete account**: two steps as in the kit (reason, then type DELETE), then the "Safe travels" screen. `api.request_deletion` sets the account to deleting, hides everything at once, ends your trip, and signs you out. **The actual erasure after 30 days is a scheduled job (HOP-115)** for the hosted setup; the database part is written and tested here, so only the schedule is left.

**Help centre**: the kit's topics and questions as app copy, and a "Contact support" link (email, opened in the phone's mail app).

## 3. Left out, and why
- **Theme (light / dark):** the app is designed dark-only so far. A light theme is a design job of its own. **See question 1.**
- **Language:** Hindi and other languages need all text moved into translation files first (HOP-018). **See question 2.**
- **Notification inbox:** it needs push and stored notifications, which come with the native build. PR #11 only does the preferences.
- **Email and linked sign-in:** accounts sign in by phone only today, so Settings shows just the phone.
- **Delete on the website (HOP-116):** later, with the hosted setup.

## 4. How it will be checked
- `pnpm db:test`: settings save and read back, visibility switches hide you from discovery, consent history is append-only, one open export request, deletion hides everything at once, and each function refuses other people.
- Typecheck, lint, smoke; `/code-review` and `/simplify`, then fix and retest.
- Simulator: edit each section and see it in the preview and from another test traveller; switch off "Show me in Dating" and check Ryan can't see Mila; pause, come back; delete a test account all the way through.

## 5. Questions
1. **Theme:** leave the theme choice out until there is a light design? (Recommended: yes, dark only for the pilot.)
2. **Language:** English only for the pilot, with translations as a later PR? (Recommended: yes.)
3. **Order:** PR #11 first, then PR #12? (Recommended: yes, because editing your profile is what testers will want first.)
