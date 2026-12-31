# Plan: fixes from the full app review, the smaller items, the notifications inbox, kit sync

Status: **done 31 Dec 2026**. PR #15 and PR #16 merged; both kits updated (Here, Empty-here, Likes-empty, Chats-empty, Blocked-people, Privacy-centre, You, Mode-switch, Rules-reminder, Notifications) and the demo app redeployed. Comes from a walk through every traveller screen on the simulator on 31 Dec 2026 (sign-in, check-in, Here, like, match, chat, meetup, You, settings, safety) plus the dev-server warnings. Three PRs, then the kit:
- **PR #15** (`feat/review-fixes`): what the review found, plus the house rules reminder and the mode switch.
- **PR #16** (`feat/notifications-inbox`): the notifications inbox.
- **Kit sync**: the remaining kit boards and the demo app.

## 1. What the review found (PR #15)

| # | What you'd notice | Fix |
|---|---|---|
| 1 | The header shows the word "hopover" in plain text, not the approved hop-h logo | One `Logo` component in the kit (mark + wordmark), used on Welcome and Here |
| 2 | Before check-in, Here is a big empty screen with one line | Say how it works in three short steps (check in after security, pick your zone, only your zone and a time range are shown) |
| 3 | Check-in keeps saying "Finding your terminal…" after it's found | The finished step reads "Location found" |
| 4 | The "Free until about" time ignores the 12 h / 24 h setting | Use the shared clock helper (the screen has its own copy) |
| 5 | When you've seen everyone, Here still uses the old centred layout, unlike the other empty states | The new empty-state style, with the kit's actions: Try the other mode, and Look again |
| 6 | Sending a like gives no sign it went | A short "Like sent" confirmation |
| 7 | If the other person completes the match, you get no sign at all | Covered by the inbox (PR #16): an unread dot on Chats and an inbox item |
| 8 | "No place fits both of your trips" doesn't say why | Say when the nearest place opens if they're closed ("Cafés here open at 05:00") |
| 9 | The first suggested opener cuts a prompt mid-word ("Someone who reads the safe…") | Cut at a word, or quote only the prompt's question |
| 10 | Dev warning: `router.canGoBack()` read while drawing (5 onboarding screens) | The `useCanGoBack()` hook |
| 11 | Dev warning: Reanimated overwrites `transform` on entrance animations (37 times) | Move the transform to an inner view where `Rise` wraps a tilted or scaled element |
| 12 | The trip bar can show stale time left (it read 0:45 after the trip was extended) | Read the trip again when the app comes back to the foreground and every few minutes |

## 2. The smaller items (PR #15)

**House rules reminder every three months (HOP-097).** Kit board "Rules-reminder". When `rules_reminded_at` is older than 90 days, the next check-in opens a short sheet with the four house rules and "Got it". `api.ack_rules_reminder()` records it. It never blocks safety tools.

**Mode switch (HOP-053).** Kit board "Mode-switch". The trip bar's mode chip opens a sheet: Dating and Networking with their state on this trip (live / paused), "Go live in both" and pause one. `api.set_live_intents()` changes the current trip's modes (only profiles that are complete and shown). "Try Networking" on the empty Here uses it too.

## 3. The notifications inbox (PR #16, HOP-101)

Kit board "Notifications".
- **Database:** `ops.notifications` exists. A trigger on the outbox writes one inbox item per event the person cares about, for each kind they left on in Settings:
  - someone liked you, or your prompt
  - you matched (both people)
  - a new message (only one unread item per chat; a new message updates it)
  - meetup proposed, accepted, cancelled, or about to start
  - your free time ends in 15 minutes
- Items expire after 7 days, and those tied to a trip disappear when it ends.
- `api.inbox()`, `api.mark_read(ids)` and `api.mark_all_read()`, plus an unread count in `api.badges()`.
- **App:** a bell on the You tab and on Here's trip bar opens the inbox. Today / Earlier groups, each item opens its chat, profile or meetup. "Mark all read". The realtime hint already used for messages refreshes the count.
- **Push:** the same items become push notifications once the Android build exists (the pilot plan).

## 4. Kit sync (after PR #16)
- Update the remaining kit boards in both kits to match the app's design fixes: Likes-empty, Chats-empty, Empty-here, Blocked-people, Settings, Privacy-centre, Help-centre, Edit-profile, Profile-preview, and the new inbox.
- Then rebuild and redeploy the installable demo app (hopover-delta.vercel.app, your `dinesh-2701` scope) so it shows the current screens.

## 5. How it will be checked
- `pnpm db:test`: rules reminder timing, set_live_intents (only complete and shown profiles, never during a hold), inbox items per kind and per setting, one item per chat, expiry, marking read, other people's items refused.
- Typecheck, lint; `/code-review` and `/simplify`, then fix and retest.
- Simulator: each row of the table above checked again; a match completed by Kabir shows a dot and an inbox item for Mila; the mode switch; the reminder appears for an account whose last reminder is 91 days old.

## 6. Questions
1. **Order:** PR #15, then #16, then the kit? (Recommended: yes.)
2. **Inbox entry point:** a bell on the You tab and on the trip bar? (Recommended: yes; the tab bar stays at four tabs.)
