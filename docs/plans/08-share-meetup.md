# Plan: share a meetup with someone you trust (HOP-082) and the first web app

Status: **approved and built** with the recommendations. Branch `feat/share`, PR #9. Not deployed: that waits for hosted Supabase.

## 1. Requirements

| Story | What it does | Acceptance criteria |
|---|---|---|
| HOP-082 Share meetup | Send a link to someone you trust, so they know where you are | A public page with an unguessable token, no app needed. It shows who, where and when, and expires after the meetup. No phone numbers or photos on the page. |
| FR-07.5 | — | "Live until the meetup ends." |
| docs/03, docs/07 | The public web app is Next.js on Vercel (`apps/web`), with the `/m/<token>` share page | Later the same app hosts marketing, the account-deletion page, and the CSAE / child-safety page. |

Kit board: Share-meetup (the sheet in the app). The web page itself has no board, so I'll build it in the same monochrome glass style.

## 2. Design

### Database: migration `20270104000010_share.sql`
- **`social.meetup_shares`**: one share per person per meetup (token, meetup, account, created, stopped).
  - The token is 24 random bytes in URL-safe text.
  - A per-person share lets the page say "**Mila** is meeting Ryan" without the page knowing either account.
  - The existing `social.meetups.share_token` stays unused.
- **`api.share_meetup(meetup)`** returns your share token (creating it if needed). Only for confirmed meetups you're in.
- **`api.stop_sharing(meetup)`** turns your link off.
- **`api.shared_meetup(token)`** is callable **without signing in** (the `anon` role), and only by token. It returns:
  - both first names, as you (the sharer) and the other person
  - the place name, landmark and zone, the terminal and airport
  - start and end times, and the state (confirmed / done / cancelled)

  It never returns photos, phone numbers, account ids, or the chat. After the meetup's end plus 30 minutes, or once stopped, it says only that the link has expired.
- **Tests:** only the member can share; the page data has no ids or photos; a stopped or expired link shows nothing; a cancelled meetup shows "cancelled"; a wrong token returns nothing; and the anonymous role can call only this one function.

### Web app: `apps/web` (Next.js App Router, in the monorepo)
- `/m/[token]`: a server-rendered page that calls `api.shared_meetup` with the publishable key and no caching. It shows:
  - "{name} is meeting {other} at {place}, Zone {zone}, {terminal} · {airport}"
  - the time window and a live/ended chip
  - "If you're worried, call them, or call 112"
  - `noindex`, no tracking
- `/`: a plain placeholder ("Hopover — coming soon"). **No legal pages**, since those wait for the lawyer.
- It uses the design tokens package and the kit's colours and fonts. Nothing else.
- Runs locally with `pnpm --filter @hopover/web dev`. The `check:agent` and CI checks include it (typecheck and lint).

### App
- **Share sheet** (kit Share-meetup) from the meetup screen: "Share my meetup".
  - "What they'll see" preview
  - **Copy link**
  - **Share** (the phone's share sheet: WhatsApp, Messages and so on)
  - "Stop sharing"
  - "They won't need the app."
- The link base comes from `EXPO_PUBLIC_WEB_URL`. Locally that's `http://<your Mac's LAN IP>:3000`, so a phone on your Wi-Fi can open it.

## 3. How it will be checked
- `pnpm db:test` (new share checks), typecheck and lint for both apps, `smoke --ios`.
- `/code-review` and `/simplify`; fix, then retest.
- Simulator: confirm a meetup → Share → Copy link.
- Browser pane: open the link on the local web app. It shows who, where and when, with no photo. Then stop sharing, or move the end time into the past, and the page shows "expired".

## 4. Open questions for review
1. **The kit's contact list** (pick trusted contacts in the app) needs access to the phone's contacts. **Recommendation:** use the phone's own share sheet instead: no contacts permission, nothing uploaded, and it works with WhatsApp. Saved trusted contacts can come with the Safety centre.
2. **Deploying the web app to Vercel.** There's no hosted Supabase yet, so a deployed page would have no database to read. **Recommendation:** build and test it locally now. Deploy it to your `dinesh-2701` Vercel account when hosted Supabase is set up; I'll ask before publishing anything.
3. **Account-deletion web page** (needed for Google Play). It needs a phone or email code flow, and its wording touches the privacy policy. **Recommendation:** its own PR, after the lawyer has seen the privacy text.
