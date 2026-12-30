# Plan: report, safety sheet, unmatch, blocked people, auto-hide

Status: **approved and built** with the recommendations. Branch `feat/report`, PR #8.

## 1. Requirements

| Story | What it does | Acceptance criteria |
|---|---|---|
| HOP-091 Report with evidence | Report someone in two taps from a chat or profile | A list of reasons; details are optional; you can block at the same time. Evidence is copied at report time. The reporter is told the outcome without names. |
| FR-08.2 / 08.7 Reasons | Fake profile, inappropriate messages, made me feel unsafe, under 18, **uses my photos or pretends to be me**, spam or selling, something else | "Uses my photos" hides the reported person's photos at once (already in api.report). |
| HOP-095 Auto-hide | Two or more independent "unsafe" or "under 18" reports | The person is hidden pending review, and this is logged in the case. |
| HOP-092 (part) Safety sheet | In every chat | Hide me now, unmatch, block, report, Emergency 112. Sharing the meetup and the Safety centre come later. |
| HOP-073 (part) Unmatch | End a chat quietly | Ends the chat and any meetup. No reason is shown to the other person. |
| HOP-090 (rest) Blocked people | See and undo blocks | Unblocking doesn't notify them and doesn't bring the old chat back. |

Kit boards: Report, Report-sent, Safety-sheet, Blocked-people (and Block-confirm, already built).
**Difference from the kit:** the Report board shows six reasons. FR-08.2 and 08.7 need a seventh, "Uses my photos or pretends to be me", and the law requires it to work within 2 hours, so I'll add it.

## 2. Design

### Database: migration `20270103000009_report.sql`
- **`api.report(profile, reason, details, also_block)`**, redefined. In one transaction it:
  - copies the evidence: the reported profile's text and photo keys at that moment, and if you have a chat, its last 50 messages (who sent each, as "reporter"/"reported", plus the text and time)
  - opens the case through `safety.open_case` (already shared with the meetup check-in)
  - hides the person's photos for "images_of_me" (as now)
  - blocks the person if asked (the same steps as api.block)

  A second report from the same person about the same account within a day adds to the open report instead of opening a new case.
- **Auto-hide (HOP-095).** Two "unsafe" or "under 18" reports from different people within 24 hours put the reported account on hold:
  - `core.accounts.safety_hold_at` is set
  - the action is logged in `safety.actions` (`hide_content`) on the case
  - a trigger on `trip.sessions` keeps any of their trips hidden while the hold lasts, covering their current trip, new check-ins and "Appear again"

  Only a moderator lifts the hold (admin tools come later).
- **`api.my_reports()`** returns your reports: the reason, when you sent it, and a status (Received → In review → Action taken / Closed, from the case state). It never shows the other person's name.
- **`api.unmatch(match)`** sets the match to `unmatched`, cancels any open meetup (vouchers follow by the existing trigger), and posts nothing to the other person. The chat leaves both lists. Unmatched people don't come back in the deck on this trip.
- **`api.blocked_people()` / `api.unblock(block_id)`.** Blocks get their own id, so the app never holds the other person's account id. The list shows the first name, the date and initials. Photos stay closed after a block by design, so there are no photos. Unblocking removes the block only; old chats and likes stay ended.

### App
- **Safety sheet** (kit board) from the shield button in a chat. It offers:
  - Hide me now / Appear again
  - Unmatch, with a confirmation
  - Block (the existing sheet)
  - Report (the new screen)
  - Emergency 112, with a confirmation, then dialling 112
- **Report screen** (`/report/[id]`), from the safety sheet or the profile view:
  - the seven reasons, details, and "Also block {name}" (on by default)
  - "{name} won't know you reported them."
  - Submit
- **Report-sent screen:** the three steps (reviewed within 24 h, action taken, you're told), plus "{name} is blocked" if you chose that.
- **You tab:** rows for Blocked people (with Unblock) and Your reports (with status).

## 3. How it will be checked
- `supabase/tests/report.sql` covers:
  - the evidence snapshot (profile and messages)
  - report + block in one go
  - a repeat report merging into the open one
  - "images_of_me" hiding photos
  - auto-hide after two independent reports, and not after two from the same person; the hold surviving a check-in and "Appear again"
  - my_reports showing no names
  - unmatch ending the chat and meetup
  - the blocked list and unblock, with no account ids sent to clients
- Typecheck, lint, smoke; `/code-review` and `/simplify`; fix, then retest.
- Simulator as Mila with Ryan: report from the chat with block → Report-sent → Your reports; unmatch; Blocked people → unblock; the 112 confirmation (not dialled).

## 4. Open questions for review
1. **Add the seventh reason**, "Uses my photos or pretends to be me", beyond the kit's six? **Recommendation:** yes; FR-08.2 and 08.7 need it, and the law sets a 2-hour limit.
2. **Auto-hide (HOP-095) in this PR?** **Recommendation:** yes. It is small (a hold column and one trigger) and it's the main protection while no moderator tools exist.
3. **Unmatch in this PR?** **Recommendation:** yes, as part of the safety sheet. Swapping contacts (the rest of HOP-073) comes later.
