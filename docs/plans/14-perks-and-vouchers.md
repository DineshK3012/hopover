# Plan: perks and vouchers

Status: **approved and built** (31 Dec 2026), with the recommended answers. PR #18 (database and traveller app) merged; PR #19 (console partners and offers, counter page) open. Kit boards updated: Voucher and Partner-redeem no longer show the PIN fallback (left out, question 4). Covers HOP-120 to HOP-123 (perks list, issuing vouchers, the voucher screen, the redeemed screen), the staff side needed to run them (offer review, HOP-143), and the counter screen (HOP-133, HOP-134). Two PRs:
- **PR #18** (`feat/perks`): the database and the traveller app.
- **PR #19** (`feat/counter`): the staff console pages for partners and offers, and the counter redeem page.

Then the kit sync and the demo redeploy, as before.

**Timing.** The pilot setup (plan 12) still starts on 5 Jan for the 9 Jan Android tester, whatever state this plan is in. If PR #19 isn't merged by then, it waits until after the field test. Nothing in this plan is needed for the field test.

## 1. What's already there

- **Tables:** `partner.partners`, `partner_users`, `offers`, `offer_venues`, `vouchers`, `redemptions`, plus `finance.ledger` (from migration 0001).
- **Issuing:** `api.accept_meetup` already issues one shared voucher when the meetup's place has a live meetup offer. It's never been tested, because there are no offers.
- **Voiding:** a trigger already voids the voucher when the meetup is cancelled or changed.
- **Redeeming:** `api.redeem_voucher` (migration 0002) checks the staff member, place, state, window and minimum spend, works out the discount and fee, and writes the ledger row and a push to the outbox.
- **Kit boards:** Perks, Perk-detail, Voucher, Voucher-redeemed, Meetup-confirmed (with the perk line), Partner-redeem, Partner-redeem-confirm and Admin-offer-review.

So most of this work is the screens, the rotating code, and the missing pieces around them.

## 2. What travellers get (PR #18)

| Screen | What it does |
|---|---|
| **Perks** (from the trip pass, and a gift icon on Here's trip bar) | Offers at places in your terminal, nearest first. Filters: All, Cafés, Lounges, Shops, With a meetup. A meetup offer says "when you both confirm a meetup here". "Featured" is labelled and limited to one per zone. The footer says venues never see your name, photo or why you're here, and that Hopover may earn a small fee. |
| **Perk detail** | The value, the place and walk time, when it's valid, the limit, and three steps for how it works. For a traveller offer: **Get offer**, which gives you a personal voucher for 2 hours. For a meetup offer: **Suggest it for a meetup**, which opens a chat to pick from. |
| **Meetup places** | An "Offer" label on places with a meetup offer. It never moves a place up the list (as now). |
| **Meetup screen** | Once confirmed, a "Meetup perk · 15% off for two" card that opens the voucher. Both people see it. |
| **Voucher** | "Hopover offer for 2" (or "for you"). No name, intent or photo. A QR code and 6 characters that change every 30 s, a countdown, and server time. Redeemable from 15 min before the start until 60 min after. Outside that window it says when it opens. On Android, screenshots of this screen are blocked; iOS can't block them, but the code changes anyway. |
| **Redeemed** | Bill, discount, what you pay, the time and a reference. Both people's screens update live, and an inbox item says "₹90 off at Runway Café". |

### How the code works
- When the app opens a voucher, the server gives it a display key made from the voucher's secret. The secret itself never leaves the server, and the key is useless once the voucher is used or ends.
- Each 30-second step, the app works out a QR value and the 6 characters from the key and the step. The counter page checks them on the server, allowing the step before and after.
- No fixed code is ever shown, so a screenshot stops working within 30 s. The current 6-character `code` column becomes an internal reference only (e.g. "HV-7Q2K" on receipts).
- **Typed codes:** the counter page sends the 6 characters with its own place. The server checks them against the few vouchers open at that place right now.

### Database changes (one migration)
- `api.perks()`: live offers at the open places in your current terminal, with walk time, limits left for you, and whether you already have a voucher.
- `api.claim_offer(offer)`: a traveller offer. It checks you're checked in, the per-user limit, the daily and total caps, and the hours; then issues a voucher for 2 hours (never past your free time).
- `api.my_vouchers()`, `api.voucher(id)`, and `api.voucher_key(id)` for the display key.
- `api.redeem_voucher` is replaced. It takes the rotating value or the typed code, not the fixed code. It adds the daily and total caps, and a "redeemed" inbox item for both people.
- `api.void_redemption(id, reason)`: within 10 min, by the staff member or a manager. It reverses the ledger row and puts the voucher back.
- The meetup issuing in `accept_meetup` gains the per-pair limit, the daily cap and the hours check. It currently checks only the total cap.
- An inbox kind `perk`, with the user's notification setting.

## 3. What staff and partners get (PR #19)

**In the staff console** (roles `partner_manager` and `admin`):
- **Partners:** add a partner (name, kind, billing email, rate card, agreement reference) and link its venues. KYC is a note only for now.
- **Offers:** create or edit an offer for a partner: scope, title, terms, value, caps, hours, intents, places, fee, featured. Submit, then review it on the Admin-offer-review board's layout: what travellers would see, the checks (plain wording, no dating language, value within the rate card), approve / ask for changes / reject, with a note. Pause and end. Every action is audited.
- **Counter staff:** invite a partner user by email with the role owner, manager or cashier, limited to some outlets.

**The counter page** (in the same Next.js app, at `/counter`, signed in as a partner user, separate from staff sign-in):
- It follows the Partner-redeem board: the outlet, today's count, the camera to scan, or "Type the code instead".
- Then the Partner-redeem-confirm board: the offer, the bill amount (for percent offers), the discount, what the guest pays, and the till discount name ("HOPOVER 15%"). Then **Confirm redemption**.
- A short list of today's redemptions, with **Void** for 10 min. No guest details, only the last 2 characters of the reference.

## 4. Questions (my recommendation first)

1. **Partner portal.** Build only the counter page now, and leave KYC, the offer builder for partners, analytics, invoices and disputes (HOP-131, 132, 135–137) to a later plan, once a real partner signs. *Or* build the whole portal now.
2. **Where the counter page lives.** In the staff console app, with its own sign-in for partner users. Split it out later if partners need their own domain. *Or* a new `apps/partner` app now.
3. **Travel offers after the trip** (HOP-124, a "Could"). Leave them out. *Or* include them.
4. **Staff PIN fallback** ("No signal? Guest enters PIN"). Leave it out for now; the counter needs signal anyway to check the code. *Or* include a daily outlet PIN.
5. **"Redeem only inside the venue's zone".** Check that the traveller's current trip is in the venue's terminal, and show the zone on the voucher, but don't need a fresh location fix to show the code. Airside GPS is poor, and staff see the guest in person. *Or* require a location fix in the zone.
6. **Hopover-funded first-meetup perk.** Support it as an offer with `funded_by = hopover` (no fee, ledger row for marketing cost), but don't create one until there's a budget. *Or* leave it out.

## 5. Tests
- **Database tests:**
  - perks list: only open places in your terminal, limits left, featured limit
  - claim: limits and caps, and no voucher past your free time
  - meetup issuing: per pair, daily cap, hours
  - the rotating value: current step and ±1 pass, old steps fail, a used voucher fails
  - typed codes are matched only at the right place
  - redemption: double redemption, the wrong place, outside the window, below the minimum spend
  - void: within 10 min only, and the ledger is reversed
  - the inbox item for both people
  - partner users only see their own outlets
- **App:** on the simulator with test offers at ZZT: browse perks, get a traveller offer, confirm a meetup at an offer place, open the voucher, redeem from the counter page in the browser, see both phones update, then void it.
- **Test data:** `pnpm test-people` adds one test partner, three offers (a meetup offer, a traveller offer, a featured lounge offer) and a counter user. Never real businesses.

## 6. Not in this plan
- Real partners, contracts and rate cards. These need the partner agreement, and the CA's opinion on GST.
- Offer terms shown to travellers are the partner's terms. Hopover's own perks terms belong in the legal drafts, which wait for the lawyer.
- Invoices and GST statements (HOP-151), POS integrations, pay in app.
