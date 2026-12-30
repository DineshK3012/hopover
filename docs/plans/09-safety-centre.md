# Plan: Safety centre and Emergency screen

Status: **draft, waiting for review**. Branch `feat/safety-centre`. This becomes PR #10.

## 1. Requirements

| Story | What it does | Acceptance criteria |
|---|---|---|
| HOP-092 (rest) Safety centre | Tips, tools and helplines in one place | Tips and helplines for each country. Works offline for the emergency numbers. |
| HOP-093 (part) Emergency | One screen for "I need help now" | Hold to call 112 (FR-08.5: hold 2 s). The police desk for my zone. |
| HOP-093 (rest) Live location | Share where you are with a chosen contact until you stop | Up to 2 h, with an explicit OS prompt (decision D3). **See question 1.** |
| NFR-10 | — | Helplines for each country. |

Kit boards: Emergency, Safety-centre.

## 2. Design

### Database: migration `20270105000011_help_desks.sql`
- **`api.help_desk()`** returns the help desk nearest your current trip, in this order: police, then information, then medical.
  - Your own zone first, then by walk time. It returns the kind, the landmark, its zone, the walk minutes and a phone number if there is one.
  - It returns nothing when you have no trip.
- `geo.help_desks` already exists, so no new table. The test-airport script gets a police desk in Zone B and an information desk in Zone A.
- Tests: the nearest desk and its order, nothing without a trip, and only signed-in users can call it.

### App
- **Emergency** (`/emergency`), from the safety sheet, the Safety centre and the "I felt unsafe" check-in screen:
  - A big **hold-for-2-seconds** button with a filling ring, then the phone's dialler opens on 112. A tap alone doesn't call, and the screen says "Hold for 2 s".
  - "Police, ambulance and fire in India." The number comes from a small table in the app, keyed by the airport's country, with 112 as the default. It works with no network.
  - The **airport police desk** card: "Zone B help desk, near security · 2 min". If the desk has a phone number, it can be called.
  - If you have a confirmed meetup, a **Share my meetup** row (the share sheet from PR #9). It sits where the kit has live location.
- **Safety centre** (`/safety`), from the You tab and the safety sheet:
  - Header: "Meet *safely*, every trip".
  - **Tips** with Before / During / After tabs: short, practical tips for airport meetups.
  - **Tools:** Hide me (a toggle for your trip), Share my meetup (your next meetup), Emergency 112, Blocked people (with a count).
  - **Helplines** for the airport's country: India, Women 181 and Police 112. The numbers are kept in the app, so they show offline.
- The safety sheet gets a "Safety centre" link at the bottom (kit).

## 3. How it will be checked
- `pnpm db:test` (help desk checks), typecheck, lint, smoke.
- `/code-review` and `/simplify`; fix, then retest.
- Simulator:
  - Emergency: a short tap doesn't call; holding fills the ring and asks to call 112 (cancelled, not dialled).
  - The help desk card shows the Zone B police desk.
  - Safety centre: the tabs, the Hide me toggle, and the tools opening the right screens.
  - Airplane mode on the simulator: the numbers still show.

## 4. Open questions for review
1. **Live location sharing (rest of HOP-093)** needs:
   - background location, which needs a development build (Expo Go can't do it)
   - Apple's background-location review
   - a live web page
   - your decision D3 written into the privacy notice

   **Recommendation:** leave it for later, together with the native build that push notifications also need. Until then, the Emergency screen offers "Share my meetup".
2. **"Talk to our safety team"** (kit). There's no support desk, phone number or chat yet. **Recommendation:** leave the button out, rather than offer help nobody answers. It comes when you have a support channel (an email, a WhatsApp number or an in-app support chat).
3. **Tip wording.** I'll write short tips (Before: chat in the app first, pick a public place, tell a friend; During: stay in public areas, keep your own drink and bag with you, leave when you want; After: check in, report anything wrong). **Recommendation:** fine to ship as app copy. It isn't legal text, but you may want your safety adviser to look at it before launch.
