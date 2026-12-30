# Plan: chat, chats list, likes inbox and tab bar

Status: **approved and built**. Branch `feat/chat`. CI went first as PR #5; this is PR #6.

## 1. Requirements (from the backlog)

| Story | What it does | Acceptance criteria |
|---|---|---|
| HOP-070 Send and receive messages | Live chat with a match | Send through the RPC, then a Broadcast nudge, then fetch since `seq`. A client id makes sends idempotent, and `seq` keeps the order. Failed sends are queued offline and resent. |
| HOP-071 Chats list | This trip's chats plus earlier trips | Unread counts and the last message. A pinned meetup and search are left out: there are no meetups yet, and search waits until lists are long. |
| HOP-062 Likes inbox | Who liked me, and who I liked | Tabs: Liked you / You liked. **Dating notes stay hidden until you match.** A like expires when either trip ends. |
| HOP-063 (part) Match moment | The match screen opens the chat | "Say hi" goes to the new chat, with openers taken from the liked item. Push is left for HOP-100. |
| Tab bar | Here · Likes · Chats · You, plus the trip stub | Matches the kit's `.tabbar` and `.orb`. "You" opens a simple screen with your name, trip pass and sign out, until the full profile (HOP-030) is built. |

Kit boards: Chats, Chats-empty, Chat-thread, Chat-new-match, Likes, Likes-empty, tab bar (dark.css `.tabbar`, `.tab`, `.orb`).

## 2. Design (architecture)

This follows docs/03 and docs/05 (ADR-003): **the database is the source of truth, and Realtime only carries hints.**

### Database: migration `20270101000007_chat.sql`
- `api.chats()`: my matches, each with the other person's name, main photo, intent, last message, unread count (`last_seq - my last_read_seq`), state (active/closed) and whether they're on this trip. Blocked pairs are left out.
- `api.chat_header(match)`: name, photo, intent, the liked item, the openers, the other person's zone and time left (only while both trips are live), and whether the chat is still open.
- `api.mark_read(match, seq)`: moves my read cursor forward only.
- `api.likes_inbox(intent)` / `api.likes_sent(intent)`: pending likes that haven't expired. The note is **null for dating** until a match (per docs/05 and HOP-062).
- `api.send_message` (existing): after the insert it calls `realtime.send({seq}, 'msg', 'match:<id>', private)`. The call is guarded, so the test image without Realtime still works.
- RLS on `realtime.messages`: a member may join `match:<id>` and no other topic. This is also guarded for when the table doesn't exist.
- Grants: clients get EXECUTE on the new `api.*` functions only.

### App
- `lib/chat.ts`: wrappers for chats, header, messagesSince, send (with a `randomUUID` client id), markRead, likesInbox, likesSent.
- `lib/use-thread.ts`: loads the thread, joins the private Broadcast channel, re-fetches since the last `seq` on each nudge, polls every 15 s as a fallback and on app resume, keeps an offline queue (sends that failed stay as "Not sent · Tap to retry"), and marks read when the thread is open.
- Routes: `(app)/(tabs)/_layout.tsx` with a custom kit tab bar over `index` (Here), `likes`, `chats` and `you`; `(app)/chat/[id].tsx` for the thread. The Hi / check-in screen stays the Here tab when no trip is live, and the trip stub then reads "Check in".
- The match screen's "Say hi" button goes to `/chat/[id]`.

### Security and privacy checks
- Every RPC checks membership and blocks. A closed chat gets `chat_closed`, and the app shows the kit's closed state.
- Zone only, never coordinates. Dating notes stay hidden until a match. No other person's IDs show in the UI.

## 3. Tests
- `supabase/tests/chat.sql`:
  - send and read in order
  - idempotent replay
  - a non-member is refused
  - block closes the chat
  - the unread count moves with mark_read and only goes forward
  - the inbox hides dating notes but shows networking ones
  - expired likes leave the inbox
  - the realtime policy refuses another match's topic
- App: typecheck, lint, smoke (`--ios`).
- Simulator, as Mila and Ryan (the second user goes through psql with a JWT):
  - match, Say hi, message both ways
  - live nudge, with polling when Realtime is cut
  - offline send, then retry
  - unread badge clears
  - likes inbox and like back
  - block closes the chat
- Review: run `/code-review` on the diff and `/simplify`, fix what they find, retest.

## 4. Open questions for review
1. **Dating notes in Likes.** The kit board shows the note (*"Your bookshop hack is real…"*), but HOP-062 and docs/05 say the note stays hidden until you match. Plan: follow the requirement and show only what they liked ("Liked your prompt: My airport ritual…").
2. **"You" tab.** Use a small placeholder for now (name, trip pass, sign out), or build the full profile screen (HOP-030) in this PR?
3. **CI.** The repo has no GitHub Actions yet, so checks only run on this machine. Plan: add a workflow running `check:agent`, lint and `db:test` on every PR, as its own small PR first.
