# Plan: meetups (suggest, accept, the meetup screen, safety check-in)

Status: **approved and built**. Branch `feat/meetups`, PR #7. Sharing (HOP-082) and vouchers (HOP-121/122) stay for later, as recommended.

## 1. Requirements (from the backlog and FR-07)

| Story | What it does | Acceptance criteria |
|---|---|---|
| HOP-080 Propose and accept | Either person in a chat suggests a public place and a time; the other accepts | Only open, public places that end ≥ 10 min before the earlier boarding. Versioned: any change resets acceptance. Partner offers never change the order of places. |
| HOP-081 Options and accept rules | The server picks the places and re-checks on accept | The place is open and on your side of security, and walk time is included. Free time is checked again on accept. |
| HOP-083 Safety check-in | 30 min after the start: Great / It was fine / I felt unsafe | "I felt unsafe" opens a top-priority safety case. Rating is optional. |
| FR-07.4 Meetup screen | Countdown, walking text ("4 min walk, near the bookshop"), open chat, cancel | — |

Kit boards: Meetup-propose, Meetup-confirmed, Meetup-checkin (and Share-meetup, see §4).

## 2. Design

### Database: migration `20270102000008_meetups.sql`
A meetup lasts 30 minutes (`ends_by = starts_at + 30 min`).
- `api.meetup_options(match)` lists places that are all of these:
  - on both people's side of security and passenger area
  - public, eligible for meetups, with an age limit both people meet
  - open from the start until `ends_by`
  - finished (`ends_by`) at least 10 min before the earlier of the two people's free time ends

  For each place it returns:
  - walk minutes: the slower of the two walks between zones, plus the walk inside the zone
  - the landmark
  - whether it's open now
  - which start times fit: now, +15 or +30 min

  Places are sorted by walk time, then name; a partner offer never moves one up.
- `api.propose_meetup(match, venue, starts_at)` creates the match's one open meetup. If one is already open, it changes it, bumps the version and clears the acceptance. Either way it posts a meetup card into the chat.
- `api.accept_meetup` (exists) is redefined:
  - The proposer can't accept their own suggestion.
  - It takes the version, so an outdated card can't be accepted.
  - It checks the place's hours and both people's free time again.
  - It posts a "confirmed" card.
  - The voucher logic is kept as it is (no partners yet).
- `api.cancel_meetup(id)`: either person can cancel. It posts a "cancelled" card.
- `api.meetup(id)` returns the meetup for its two members only:
  - the place, landmark and walk minutes
  - the start time, version and state
  - who suggested it
  - both people's first names and photos
- `api.pending_checkin()` returns the most recent confirmed meetup where all of these hold:
  - it started 30 or more minutes ago, within the last day
  - the caller hasn't answered the check-in yet
- `api.meetup_checkin(id, outcome, rating, note)`. Choosing "unsafe" opens a safety case at priority 0 (top) with a 1-hour SLA, about the other person, and keeps the note as evidence.
- The every-minute job also marks proposals whose start has passed as expired, and confirmed meetups whose end time has passed as completed.
- A block already cancels meetups (api.block). When either trip ends, open proposals for it are cancelled.
- Tests in `supabase/tests/meetups.sql`:
  - the options rules (closed, too late, the other side of security, age limits)
  - suggest → change → the old version can't be accepted → accept
  - the proposer can't accept
  - cancel
  - checking in "unsafe" opens a case
  - the expiry job
  - only the two members can see a meetup

### App
- **Chat:**
  - "Suggest a meetup" chip above the composer, and a coffee button in the header (kit).
  - A meetup card in the thread. To the other person it shows **Accept** and **Suggest another**; to the person who suggested it, "Waiting for Ryan". Once confirmed it shows "View meetup"; once cancelled, a dashed outline.
- **Meetup-propose sheet:** places from `meetup_options` with walk time and "Open", then Now / In 15 min / In 30 min (only the times that fit), then "Send suggestion".
- **`/meetup/[id]`** (Meetup-confirmed):
  - the place and zone, both faces, a "Starts in" ring with split-flap minutes, and the walk text
  - "We'll check in on you after 30 min"
  - Open chat; Cancel meetup (with a confirmation)
- **Safety check-in** (Meetup-checkin): when the app opens or the Here tab comes into view, `pending_checkin` is asked. If one is due, the check-in screen opens (Great / It was fine / I felt unsafe, stars, a note "Only our safety team sees this"). Push reminders come with HOP-100.
- **Trip pass:** shows the next confirmed meetup, if there is one.

## 3. How it will be checked
- `pnpm db:test` (new meetups checks), typecheck, lint, smoke.
- `/code-review`, then `/simplify`; fix, retest.
- Simulator, as Mila with Ryan (Ryan through the database calls, as himself):
  - suggest, then Ryan changes the time, then Mila accepts
  - the meetup screen counts down; cancel from either side
  - check-in after a start time set in the past, including "I felt unsafe" opening a case

## 4. Open questions for review
1. **Sharing with a trusted contact (HOP-082)** needs a public web page that opens without the app. The repo has no web app yet, and Supabase won't serve web pages from its functions. **Recommendation:** leave HOP-082 for its own PR. That PR would add a small web app on Vercel (your `dinesh-2701` account) for the share page, and later for the account-deletion page the privacy docs need. The Share button would come in that PR.
2. **Meetup length.** 30 minutes, fixed. **Recommendation:** keep it fixed for the pilot; it keeps the "ends 10 min before boarding" rule simple.
3. **Vouchers (HOP-121/122)** need partner venues and offers that don't exist yet. **Recommendation:** leave them out; the existing voucher code in accept_meetup stays as it is and is tested later.
