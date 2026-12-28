# Hopover: Venue Partnerships, Vouchers, Travel Affiliates and Payments (Research)

Researched 2026-12-15. Every claim has a source URL. Labels used:
- **[UNCERTAIN]**: sources conflict, are old, or come from third-party aggregators only.
- **[INFERENCE]**: my design reasoning, not a sourced fact.
Commercial rates are rarely public. Where none was found, the doc says so.

---

## 0. TL;DR

- Airport dining programs follow one of three models:
  1. **Card-linked fixed credit, reimbursed per visit.** Priority Pass and DragonPass work this way.
  2. **Ordering marketplace or white-label platform.** Servy (formerly Grab) and AtYourGate work this way, usually under contract with the airport or concessionaire.
  3. **Concessionaire-run outlets.** At DEL T3 the operators are TFS, its JVs and SSP. You sign one master agreement per operator, not one per cafe.
- In India, dine-out platforms (Zomato/District, Swiggy Dineout, EazyDiner) have settled on **"pay your bill in-app"**:
  - The customer pays the restaurant's bill through the platform.
  - The platform applies the offer, keeps a commission as a % of Net Sales, and settles the rest.
  - Paying in-app is the anti-fraud mechanism, because the redemption and the payment are the same event.
- Global voucher platforms (Groupon, Too Good To Go, Fever) use a **prepaid voucher plus staff-side validation**: barcode or QR scan, or a customer swipe in front of staff. The merchant is paid **after redemption**.
- **Recommendation for Hopover [INFERENCE]:**
  - Start with a **"Meet-up Perk"**: a fixed-value or % offer tied to a confirmed match meeting at a partner venue.
  - Redeem it by **in-app pay-the-bill over UPI through Razorpay Route** (split payout and hold), with a staff PIN and QR check as the fallback.
  - Charge a commission on redeemed value only.
  - Earn travel revenue from affiliate links (Travelpayouts first, then direct programs), shown as clearly labelled, non-intrusive cards.

---

## 1. Airport dining and retail digital programs

### 1.1 Priority Pass restaurant credits (Collinson)
How it works:
- Some card-issued Priority Pass memberships include a dining credit at participating airport restaurants, typically about $28–30 per member and guest. Some locations give $15. Issuers have been dropping the perk; Capital One Venture X lost it from 2023-01-01. https://www.nerdwallet.com/travel/learn/great-uses-of-the-priority-pass-restaurant-credit
- Redemption: the member shows the Priority Pass card (digital or physical) and boarding pass. The credit is deducted from the bill. The customer pays the overage, and tips are not covered. Same source, plus https://thepointsguy.com/credit-cards/priority-pass-airport-restaurant-credit/
- Collinson's own wording for one partner: "The restaurant will deduct US$28 per visit… for a maximum of $56." https://collinsongroup.com/en/insights/priority-pass-expands-dining-options-for-members-at-jfk-airport

Commercials:
- Priority Pass reimburses the restaurant a fixed amount per visit, below the credit value. One 2018 case: $23 reimbursed on a $28 credit, roughly 80–90% of face value. https://viewfromthewing.com/2018/06/09/how-much-restaurants-get-reimbursed-by-priority-pass-and-whether-its-profitable/ **[UNCERTAIN: 2018, anecdotal]**
- Restaurants leave the program often (for example the LAX exits). The economics are thin for the venue. https://onemileatatime.com/lax-restaurant-leaves-priority-pass/

Lesson for Hopover [INFERENCE]:
- A fixed-value credit is easy for staff to apply.
- Venues will churn if reimbursement is below their margin. Fund offers with venue discounts on incremental covers, not with Hopover subsidy.

### 1.2 DragonPass and LoungeKey (Mastercard Airport Experiences)
- DragonPass "Dine & Fly" flow:
  1. The member registers in the app.
  2. At the venue, the member tells staff they are using DragonPass.
  3. The member taps **Redeem** in the app, and the discount or set meal is applied.
  https://boubyan.bankboubyan.com/en/business/cards/credit-card/dragonpass
- DragonPass claims 650+ dining and retail locations. Offers follow each venue's own terms and can change without notice. https://www.dragonpass.com/about and https://www.dragonpass.com/explore/dining-offer/A10210/R03096
- Mastercard Airport Experiences (provided by LoungeKey) lists dining, shopping and spa offers in its app. https://airport.mastercard.com/
- I found no public LoungeKey redemption mechanics or rates. **[UNCERTAIN]**

### 1.3 Grab / Servy
- Founded 2014 as an airport mobile ordering app. Rebranded to Servy, an enterprise self-service platform covering mobile and web ordering, kiosks, and QR/NFC order-and-pay at table. Ordering works without an app download. https://runwaygirlnetwork.com/2021/01/12/press-release-grab-rebrands-as-servy-to-reflect-company-evolution
- Claims more than 40 US airports and over 80 worldwide.
  - SFO deal: a JV with Palazzo Concessions. https://moodiedavittreport.com/servy-to-develop-mobile-ordering-and-delivery-platform-at-san-francisco-airport/
  - O'Hare: program awarded 2022. https://www.aviationpros.com/airport-business/airport-infrastructure-operations/airport-revenue/concessionaire-retail/press-release/21270612/grab-servy-continues-to-strengthen-us-presence-with-award-of-ohare-mobile-ordering-and-delivery-program
- Commercial model: airport programs are increasingly "subscription-led" (Servy interview). https://moodiedavittreport.com/powered-by-servy-being-nimble-in-the-face-of-shifting-markets-and-consumer-expectations/ **[UNCERTAIN: no public rates]**
- Partner pitch: "increase day of travel revenue". https://getgrab.com/partners

### 1.4 AtYourGate
- Launched 2018 in San Diego. Food and retail ordering with gate delivery for travellers, crews and airport staff. Has run at EWR, LGA, JFK and ONT, plus a robot pilot at PHL. Partnered with Servy for contactless order-and-pay.
  - https://apps.apple.com/us/app/atyourgate/id1538762724
  - https://www.aviationpros.com/airport-business/airport-infrastructure-operations/press-release/21215701/grab-servy-and-atyourgate-roll-out-contactless-order-and-pay-and-delivery-programs-at-international-airports-across-the-us
- OTG / CIBO Express: nothing current found. **[UNCERTAIN]**

### 1.5 Delhi IGI (DIAL) specifics
- **DIAL site:** has "Shop" and "Dine" service sections with "exclusive airport deals". https://www.newdelhiairport.in/dine-and-shop (read via agent-browser)
- **Duty free:** run by Delhi Duty Free Services, a JV of DIAL, IDFS and Aer Rianta International.
  - "Click and collect": book online, collect on the day of travel.
  - "Shop n Collect": collect on return at arrivals.
  - International boarding pass and passport required.
  - https://www.aviationpros.com/airports/airport-revenue/concessionaire-retail/news/21157739/delhi-airports-duty-gree-store-starts-online-click-and-collect-service
- **Gate delivery:** https://moodiedavittreport.com/delhi-duty-free-introduces-gate-delivery-service/
- **Food ordering:**
  - DIAL "Food Genie": self-order kiosks with delivery near the boarding gates, T3 (2019). https://business-standard.com/amp/article/pti-stories/passengers-can-now-get-food-served-near-boarding-gates-at-delhi-airport-terminal-3-119121301027_1.html
  - Shopflydel.in pre-order (2016). https://www.businesstraveller.com/news/2016/12/14/dial-launches-e-shopping-platform-flyers/ **[UNCERTAIN: may be defunct]**
- **Third-party pre-booked airport meals:** EaseMyTrip x Hoi (Dec 2025) shows OTAs are entering this space. https://www.businesstoday.in/amp/latest/corporate/story/no-more-wait-for-airport-food-easemytrip-partners-with-hoi-to-offer-pre-booked-airport-meals-508046-2025-12-24
- **DigiYatra:**
  - Consent-based face-biometric boarding.
  - App-to-app boarding-pass sharing with IndiGo (Oct 2025), and reportedly with Air India and MakeMyTrip. https://www.biometricupdate.com/202510/ingigo-digi-yatra-seal-face-biometrics-based-app-integration-deal-to-streamline-travel
  - Data recipients are limited to airlines, airports and immigration. https://www.icao.int/sites/default/files/APAC/Meetings/2024/2024%20AOP-SG-8/4-Information%20Papers/DigiYatra_Overview_IP20.pdf
  - A 2026 Kerala PIL alleges commercial data use. https://en.wikipedia.org/wiki/Digi_Yatra
  - **Implication [INFERENCE]:** don't plan on DigiYatra as a data source for Hopover. Verify flights via the user's boarding-pass scan or airline PNR instead.

### 1.6 Who runs F&B and lounges at DEL T3
- **2009 award (10-year concessions):**
  - TFS: two packages.
  - Devyani: one landside package.
  - SSP with IDFS: Domestic Security Hold Area.
  - https://moodiedavittreport.com/?p=354557
- **SSP:** held 49% of TFS. The SSP-TFS JV runs café brands at nine Indian airports. https://moodiedavittreport.com/?p=376914
- **TFS Delhi T3 (2026):** signed a supplementary DIAL licence on 2026-01-05 extending **28 F&B outlets at T3 until 2026-09-30**. https://scanx.trade/stock-market-news/stocks/travel-food-services-signs-licensing-agreement-with-dial-for-delhi-t3-operations/29506720
- **GMR Hospitality:** a GMR Airports x TFS JV, reported as selected to run T3 F&B outlets. https://dailypioneer.com/news/gmr-hospitality-to-operate-outlets-at-delhi-airports-t3 **[UNCERTAIN: the date and status relative to the Sept-2026 expiry are unclear. Verify current operators before outreach.]**
- **Lounges:** Encalm Hospitality runs Encalm lounges at T3 (Domestic, International, and Encalm Privé for business and first class).
  - https://www.prioritypass.com/lounges/india/new-delhi-indira-gandhi-intl/del19-encalm-lounge
  - https://livefromalounge.com/delhi-t3-international-lounge-open/
  - One 2025 guide lists a lounge as closed during redevelopment. **[UNCERTAIN]**
- **Implication [INFERENCE]:** at DEL, most cafés belong to a few concessionaires (TFS/GMR Hospitality JV, SSP, Devyani, and others) under DIAL licences.
  - Any in-terminal promotion may need **DIAL commercial or marketing consent**.
  - Offers need concessionaire HQ approval, not individual outlet managers.
  - Pilot BD should target: (1) the concessionaire group, (2) the DIAL non-aero or retail team, (3) Encalm for lounge passes.

---

## 2. Voucher and offer platforms: issuance, redemption, fraud, commission

| Platform | Issuance | Redemption at venue | Money flow | Commission (public?) |
|---|---|---|---|---|
| **Zomato Dining / District** | Merchant sets offer % in Zomato Dashboard with a locked Validity Period | Customer **pays the bill in the app**; offer auto-applied | Zomato collects Net Sales, deducts commission + PG fee, settles on a "Payment Settlement Day"; monthly GST invoice | % of Net Sales "as set out in the Form" (not public). 2022 NRAI: 4–12% on pay-bill **[UNCERTAIN]** |
| **Swiggy Dineout** | Table booking + offers; Swiggy One / pay-bill | In-app bill pay (Swiggy UPI plug-in) | Platform-collected | Not public. Disputes over deductions without consent |
| **EazyDiner** | Prime deals (≥25% off at Prime restaurants) | **PayEazy** in-app bill payment; points credited on pay | Platform-collected | Not public |
| **magicpin** | Prepaid vouchers bought in-app (historically cash went to the merchant up front, 120-day validity) | Select voucher in the app at checkout / pay via magicpin | Prepaid | Not public |
| **Groupon** | Merchant-agreed deal; customer prepays | **Scan barcode in the Groupon Merchant app** or redeem in Merchant Center | Paid **after redemption**, weekly or twice-monthly; refunds after redemption clawed back | Contract-specific; examples at 20–30% |
| **Too Good To Go** | Store lists Surprise Bags | Customer **swipes the in-app slider in front of staff** | Prepaid; quarterly payouts | Annual fee + per-bag commission (amount not public) |
| **ClassPass** | Partner sets schedule; dynamic rate | Check-in / attended reservation | Paid per attended booking, monthly via Tipalti | Dynamic rate floor; monthly payout cap of 90% of membership price |
| **Fever** | Venue ticketing | **Staff QR scan** (Fever Partners app); real-time QR/RFID validation | Ticketing platform | Not public |
| **Timeleft** (closest product analogue) | Matched group dinners at partner restaurants | Customer pays Timeleft for matching; **meal paid directly to the restaurant** | Separate | Partnerships start after a venue scores well 4–5 times |

Sources:
- Zomato Dining merchant terms (read in full via agent-browser): https://www.eternal.com/policies/zomato-dining/
  - Key clauses:
    - Commission is a % of Net Sales.
    - Offers are locked for the Validity Period, and changes take 2 days to apply.
    - Commission changes need 45 days' notice.
    - Monthly invoice within 7 days, issued per state for GST.
    - Merchant handles TDS on commission.
    - Merchant must honour the offer for the whole table and may not discriminate against platform payers.
    - 30-day termination.
  - NRAI 2022 figure: https://www.indiatvnews.com/news/india/zomato-pay-swiggy-diner-discount-progs-against-interest-of-restaurant-owners-nrai-2022-09-02-804919
  - District SplitPay (each diner pays their share in-app): https://www.afaqs.com/news/advertising/still-arguing-over-the-bill-district-by-zomato-launches-splitpay-12027395
- Swiggy UPI: https://blog.swiggy.com/news/swiggy-launches-swiggy-upi-for-faster-payment-experience
  - Bengaluru dispute over deductions and settlement statements: https://inc42.com/buzz/after-boycott-calls-swiggy-to-refund-alleged-unauthorised-charges-to-restaurants/
  - Consent-based discounts agreed: https://www.angelone.in/news/market-updates/swiggy-zomato-agree-to-consent-based-discounts-bengaluru-hotel-bodies-defer-boycott-to-september-1-2026
  - Dineout misleading "cost for two" liability (₹1 lakh): https://www.businesstoday.in/india/story/misleading-buffet-price-delhi-consumer-court-slaps-swiggy-restaurant-rs1-lakh-fine-559377-2026-10-04
- EazyDiner: https://www.eazydiner.com/food-trends/what-is-payeazy-eazydiner and https://www.eazydiner.com/premium-prime-dining
- magicpin: https://magicpin.in/save-the-local **[UNCERTAIN: old]**; merchant app https://apps.apple.com/in/app/magicpin-merchant-app/id1528283353
- Groupon:
  - https://www.groupon.com/merchant/pricing
  - https://groupon.com/merchant/working-with-groupon/how-it-works/how-to-redeem-groupon-vouchers
  - https://groupon.com/merchant/working-with-groupon/how-it-works/groupon-payments-and-promotional-programs (payout frequency conflicts across pages: **[UNCERTAIN]**)
- Too Good To Go: https://toogoodtogo.com/en-ca/business and https://www.toogoodtogo.com/en-us/terms-and-conditions-marketplace
- ClassPass: https://classpass.com/partners/blog/classpass-payouts-pricing-policies-rates and https://classpass.com/terms/gym-partners
- Fever: https://business.feverup.com/industries/theatre-ticketing-software and https://sourceforge.net/app/fever-partners/android/ **[UNCERTAIN: third-party listing]**
- Timeleft: https://timeleft.com/blog/dinner-with-strangers/ and https://www.rte.ie/lifestyle/living/2024/0319/1438734-would-you-dine-with-5-strangers-this-new-app-will-set-you-up

### 2.1 Redemption flow patterns (step by step)

**A. In-app bill pay (Zomato/District, EazyDiner PayEazy, Swiggy Dineout). Strongest for India.**
1. The user selects the venue and the offer in the app. Optionally, check-in is gated by geofence.
2. The user eats and receives the bill from staff (from the POS).
3. In the app: "Pay bill". The user enters the bill amount, or scans the bill or table QR.
4. The app computes the discount and the user pays the net amount over UPI intent or card.
5. The venue gets an instant confirmation in the merchant app or by SMS. Staff check it on a screen with an animated or time-stamped success page and a short code.
6. The platform settles net sales minus commission on a schedule and invoices commission monthly with GST.
- Fraud property: no separate "voucher" exists to leak. The discount only exists when money flows through the platform.

**B. Prepaid voucher plus staff validation (Groupon, magicpin vouchers, Too Good To Go).**
1. The user buys the voucher, which gets a unique code or barcode.
2. At the venue, staff scan it in the merchant app, or the user swipes in front of staff (Too Good To Go).
3. The code is marked used server-side. A refunded voucher already marked redeemed is clawed back from the merchant.
4. The merchant is paid after redemption. Unredeemed expired vouchers are refunded.

**C. Card-linked or membership credit (Priority Pass, DragonPass).**
1. Staff check the membership card or QR plus the boarding pass.
2. Fixed credit is deducted.
3. The venue is reimbursed per visit by the program.

**D. Attendance-based (ClassPass, Fever).**
- Staff scan or check in, and payout follows the attended booking.

### 2.2 Fraud controls seen or implied
- **One-time codes marked used server-side**, with staff-side scan. Groupon warns merchants to check status before servicing.
- **Payment-coupled redemption**: an offer only applies to in-app payments (Zomato terms). This removes "show screenshot" fraud.
- **Live-proof UI**: Too Good To Go's swipe happens in front of staff. [INFERENCE] Add an animated or rotating element and a server time-stamp so screenshots don't work.
- **Offer locks**: Zomato forbids offer changes during the Validity Period, so a merchant can't bait-and-switch.
- **Merchant non-discrimination and full-table honouring** (Zomato terms).
- **Refund clawbacks** from the next payout (Groupon). **Settlement holds** (Razorpay Route `on_hold`, Section 6).
- **Recommended for Hopover [INFERENCE]:**
  - One redemption per matched pair per meeting.
  - Both users must be within the venue geofence (terminal indoor area), and both boarding passes verified for the same airport and day.
  - Velocity limits per device, user and venue.
  - Bill-amount sanity checks against the venue's typical ticket.
  - Staff PIN or merchant-app confirm for non-integrated venues.
  - Anomaly review on a venue's redemption share (collusion).

---

## 3. POS integrations

| POS | Market | Offer/redemption API notes |
|---|---|---|
| **Petpooja** | India (very common in QSR/cafés) | Online Ordering API `save_order` pushes orders with **discount** fields into the POS. Credentials: app-key, app-secret, access-token, restID. callback_url for status. No public coupon API found. https://apis.io/apis/petpooja/petpooja-orders-api/ **[UNCERTAIN: third-party profile]**, https://blog.petpooja.com/operations-workflows/must-have-integrations-for-managing-your-restaurant/ |
| **Restroworks (ex-Posist)** | India and global chains | "Open API". Loyalty marketplace partners (Capillary, OptCulture, LoyaltyPlant…) with real-time earn/burn sync. https://www.restroworks.com/restroworks-api, https://www.restroworks.com/marketplace/capillary/ |
| **Toast** | US | Loyalty Integration API: the POS calls your endpoint, your system validates and accepts or rejects a redemption, and Toast applies it as a check- or item-level discount. Discounts can also be POSTed to `/orders/{guid}/checks/{guid}/appliedDiscounts`. Not available during a POS internet outage. https://doc.toasttab.com/doc/devguide/apiLoyaltyProgramIntegrationOverview.html, https://doc.toasttab.com/doc/devguide/apiLoyaltyDiscountProcessing.html |
| **Square** | Global | Catalog API **Pricing Rules** (product sets + time periods) auto-apply discounts on POS and Orders API (`pricing_options.auto_apply_discounts`). Loyalty API manages reward-based discounts. https://developer.squareup.com/docs/catalog-api/cookbook/auto-apply-discounts, https://developer.squareup.com/docs/orders-api/discounts |
| **Lightspeed (K-Series)** | Global | Not verified in this pass. **[UNCERTAIN]** |

Implication [INFERENCE]:
- Airport concessionaires (TFS, SSP) likely run enterprise POS. The specific systems are unverified.
- Don't block the pilot on POS integration. Use pay-in-app plus the merchant app, with POS-agnostic reconciliation from the settlement report.
- Build POS adapters later in the order Petpooja/Restroworks (India), then Toast/Square (global). The Toast-style pattern of "POS calls platform to validate" is the target design.

---

## 4. Merchant self-serve portal features (observed)
- **Listing data:**
  - Name, address, contact, hours, menus, price lists, tax rates.
  - Must be kept current; Zomato requires updates within 1 day of a change.
  - Content guidelines and image rights. https://www.eternal.com/policies/zomato-dining/
- **Offer management:**
  - Set discount % and validity, with change lead time.
  - Bank or co-funded offers need a third-party NOC (Zomato terms).
  - Consent for every promotional deduction (Bengaluru dispute outcome). https://inc42.com/buzz/after-boycott-calls-swiggy-to-refund-alleged-unauthorised-charges-to-restaurants/
- **Redemption tools:**
  - Barcode or QR scan in a mobile merchant app.
  - Desktop redeem, plus a voucher status lookup (Groupon Merchant app). https://apps.apple.com/us/app/id400579318
- **Capacity and schedule:**
  - Class or slot rosters and live attendance.
  - Reservation history including no-shows and late cancels (ClassPass). https://classpass.com/partners/blog/classpass-payouts-pricing-policies-rates
- **Payouts and reports:**
  - Payout reports (ClassPass), a Payments tab (Groupon).
  - Vendor recon and split-settlement reports (Cashfree).
  - **Itemised settlement statements showing every deduction.** Indian restaurant associations demand this explicitly.
- **India compliance:**
  - Monthly GST commission invoice from the state-registered office.
  - TDS certificate upload and refund flow (Zomato terms).
  - Linked-account KYC (PAN, GSTIN, bank) for split payouts (Razorpay Route / Cashfree).
- **Engagement:**
  - Order and in-store management, "business health" tracking (magicpin merchant app). https://apps.apple.com/in/app/magicpin-merchant-app/id1528283353

---

## 5. Travel affiliate programs

| Program | Access | Commission (public figure) | Tracking / cookie | Status states |
|---|---|---|---|---|
| **Travelpayouts** (aggregator: Aviasales, Kiwi, Booking, many more) | Single account, `marker` partner ID in links | Per brand | Per brand | Dashboard: Pending → Confirmed / Canceled; stats API `state`: pending / paid / canceled. Earnings hit the balance only after Confirmed |
| **Kiwi.com** (via Travelpayouts) | Travelpayouts | **3%** per confirmed booking (~$13.50 avg) | **30-day** | via TP |
| **Skyscanner** | Impact (also via Travelpayouts / Cuelinks India) | CPC / rev-share; rates vary **[UNCERTAIN]** | 30-day (reported) | Impact |
| **Booking.com** | Historically own AID program; reports say now via CJ / Awin | ~4% of stay or 25–40% of Booking's commission **[UNCERTAIN, conflicting]** | Session-based vs 30 days **[UNCERTAIN]** | Booked → stayed (paid after stay) |
| **Agoda Partners** | Direct | ~4–7% tiered by volume **[UNCERTAIN]**; official agreement PDF exists | — | — |
| **Expedia Group** | Direct (Travel Creator / Affiliate) | "Up to 4%" per eligible booking (official) | — | — |
| **MakeMyTrip** | Indian networks (Cuelinks, vCommission, EarnKaro, INRDeals) | ~₹90–180 per flight/hotel sale; CPS; last-paid-click; some say hotels only **[UNCERTAIN]** | Network | Validation on successful booking |

Sources:
- Travelpayouts:
  - https://support.travelpayouts.com/hc/en-us/articles/205895688
  - https://support.travelpayouts.com/hc/en-us/articles/360019864079-API-of-affiliate-programs-booking-statistics
  - Postback (third-party description): https://readme.anytrack.io/docs/travelpayouts
- Kiwi: https://www.travelpayouts.com/en/offers/kiwi-affiliate-program
- Skyscanner: https://www.travelpayouts.com/blog/skyscanner-flight-affiliate-program/ and https://www.cuelinks.com/campaigns/skyscanner-india-affiliate-program
- Booking.com: https://track360.io/blog/booking-com-affiliate-partner-program-operator-teardown-2026 and https://www.awin.com/au/advertisers/partner/booking.com
- Agoda: https://partners.agoda.com/en-us/faq.html and https://partners.agoda.com/Content/pdf/Agoda_OnlineAffiliateAgreement.pdf
- Expedia: https://partner.expediagroup.com/en-us/solutions/explore-our-affiliate-program
- MakeMyTrip: https://earnkaro.com/blog/earn-money-by-becoming-a-makemytrip-affiliate/ and https://www.cuelinks.com/campaigns/makemytrip-flights-affiliate-program

Design notes [INFERENCE]:
- **Sub-ID tagging:** put an opaque Hopover click ID in the `sub_id`/`label`/`marker` sub-parameter. Never put a user ID or PII in the URL; this also follows the privacy rule.
- **Statuses:** store clicks, then ingest postbacks or poll the stats API. Map each program's statuses to a common model: `clicked → pending → confirmed → paid | cancelled`.
- **Recognition:** count revenue only on confirmed or paid, never on pending.

---

## 6. Payments

### India
- **Razorpay Route:** split the payment to Linked Accounts (venues) with transfers at payment time.
  - `on_hold: true` holds settlement indefinitely. `on_hold_until` sets a timed hold; settlement happens the next working day after expiry.
  - Holds can be modified later per transfer ID.
  - `settlement_status: on_hold` is visible on the transfer.
  - A linked-account schedule must be ≥ the main account's schedule.
  - https://razorpay.com/docs/api/payments/route/modify-settlement-hold and https://razorpay.com/route/
- **Cashfree Easy Split:**
  - Vendor splits with commission as an amount or %.
  - Vendor settlement modes: Instant, Standard, On-Demand.
  - Deferred settlement eligibility date per order and vendor.
  - Refunds adjusted against vendor settlements.
  - Vendor recon reports.
  - Enabled via account manager.
  - https://www.cashfree.com/docs/payments/split/overview and https://www.cashfree.com/docs/payments/split/faq
- **UPI:**
  - NPCI moved app and mobile-web merchants to **UPI Intent** and web merchants to **dynamic QR** instead of Collect (compliance by 2024-04-30). https://www.npci.org.in/PDF/npci/upi/circular/2024/UPI-OC-190-FY-23-24-Reiteration-of-compliance-to-OC-163-OC-163A-and-OC-100.pdf
  - Cashfree blocked UPI Collect on Android and desktop from 2026-02-28. https://www.cashfree.com/docs/payments/manage/payment-methods/upi-collect
  - Verify status via webhook. https://razorpay.com/docs/payments/payment-gateway/s2s-integration/accept-payments-json-v2/upi-intent
- **Regulatory:**
  - Pooling or holding funds for third-party merchants is payment-aggregator activity.
  - Use a licensed PA (Razorpay or Cashfree) rather than collecting into Hopover's own account. RBI's carve-out covers only direct P2PM UPI with no pooling. https://www.business-standard.com/finance/news/rbi-gives-compliance-breather-for-small-merchant-upi-transactions-126022601192_1.html **[UNCERTAIN on scope; get legal review]**
- **GST:**
  - Platform commission or service fees generally attract **18% GST**. https://busy.in/gst-rates/ecommerce-operator/ **[secondary source]**
  - Under **Section 9(5)**, an e-commerce operator collecting for **restaurant services** pays the GST on those restaurant services itself and files GSTR-8 (Circular 167/2021). https://www.gstcouncil.gov.in/sites/default/files/2024-06/circular-167-2021-gst.pdf
  - TCS under Section 52 applies to non-notified supplies. https://cleartax.in/s/gst-on-notified-services-ecommerce-operators-95
  - **Critical [INFERENCE / needs CA review]:** if Hopover collects the bill, it may count as an ECO supplying "restaurant service" and become liable for GST on the meal under 9(5). That is a big compliance burden.
  - Options:
    1. **Discount-only model.** The venue bills and collects on its own POS/UPI. Hopover only issues the perk and invoices the venue a commission at 18% GST. This avoids 9(5).
    2. **Hopover-collected pay-bill.** Accept 9(5) obligations as Zomato does.
  - Note: Circular 167 targets restaurant services "supplied through" an ECO. Airport outlets may also be outside the "specified premises" carve-outs. Verify with a CA.
- **TDS:** merchants deduct TDS on commission paid to the platform (Zomato terms).

### Global
- **Stripe Connect:**
  - Destination charges with `application_fee_amount` (must be positive and below the charge), or separate charges and transfers (fee taken by reducing the transfer). https://docs.stripe.com/connect/destination-charges and https://stripe.com/docs/connect/special-case-transfers
  - Stripe India is invite-only and some Connect configurations (destination charges / on_behalf_of) aren't supported there. https://support.stripe.com/questions/stripe-india-support-for-marketplaces
  - Use Razorpay or Cashfree in India and Stripe Connect elsewhere.

---

## 7. Ads and sponsored placements without hurting trust
- Bumble's monetisation principles, as reported by a former ad lead (self-reported):
  - "Native first", no pop-ups, strict frequency caps.
  - Formats: sponsored Opening Moves, profiles, badges, Question Game.
  - https://contra.com/p/oLlQZAM7-bumble
- Beauty brands advertise on Bumble. https://www.glossy.co/beauty/beauty-brands-are-seeking-new-customers-on-bumble
- Backlash risk: Bumble's 2024 billboard campaign was pulled with an apology, and brand metrics fell. https://yougov.com/en-us/articles/51733-from-rebrand-to-controversy-bumbles-brand-health-struggles-in-2024-2025
- India rules:
  - ASCI's Deceptive Design Patterns guidelines are effective 2023-09-01. They require disclosure of ads disguised as organic content and cover drip pricing, false urgency and similar patterns. https://www.khaitanco.com/thought-leaderships/ASCI-guidelines-on-deceptive-design-patterns-in-digital-media-advertisements
  - The DoCA dark-patterns guidelines were drafted in 2023. https://www.medianama.com/wp-content/uploads/2023/10/AIC-in-its-comments.pdf **[UNCERTAIN: final status not verified here]**
  - The Swiggy "cost for two" case shows the platform is jointly liable for misleading venue pricing.
- **Hopover rules [INFERENCE]:**
  - Never sponsor people, profiles or match ranking.
  - Sponsorship only on **places and travel cards**, always labelled "Sponsored" or "Partner offer".
  - Ranking of meet-up venue suggestions is primarily safety and proximity (public, staffed, airside near both gates, open now). A sponsored venue can only be **boosted among already-eligible venues**, with at most 1 sponsored slot.
  - No fake urgency ("only 2 left!") unless it's true.
  - Show the full price and conditions before redemption.
  - Frequency caps; no interstitials during chat.
  - Users can hide offers.

---

## 8. Airport venue reference data
- **OpenStreetMap:**
  - Simple Indoor Tagging uses `indoor=*`, `level=*` and the building's local level numbering. https://wiki.openstreetmap.org/wiki/Simple_Indoor_Tagging
  - Airport features use `aeroway=*`. https://wiki.openstreetmap.org/wiki/Aeroway
  - **No standard airside tag.** Community suggestions use `airside=yes/no` on terminal POIs. https://community.openstreetmap.org/t/how-to-map-security-control-indoor-in-airports/119759 **[UNCERTAIN]**
  - Licence: ODbL. Attribution is required, and share-alike applies to a derived database.
- **Google Places:**
  - `place_id` may be cached. Most other content, such as lat/lng, is limited to temporary caching (30 days) under the Maps Service Terms.
  - So Google can't be the persistent master venue DB. Keep your own venue records keyed to `place_id`.
  - https://cloud.google.com/maps-platform/terms/maps-service-terms/ **[verify current Places policy page]**
- **Airport sites:** DIAL "Dine" and "Shop" pages (https://www.newdelhiairport.in/dine-and-shop) give outlet lists by terminal and zone. They are scrapeable for seeding, but check the terms. Prefer a data agreement with DIAL.
- **Lounge directories:** Priority Pass, Mastercard Airport Experiences and AmEx list lounge locations, hours, airside zone and max stay (for example Encalm "Maximum 2 hour stay").
  - https://www.prioritypass.com/lounges/india/new-delhi-indira-gandhi-intl/del19-encalm-lounge
  - https://airport.mastercard.com/en/lounge-finder/lounge?loungecode=DEL19
- **Recommended [INFERENCE]:**
  - An internal `venue` table: airport, terminal, `zone` (landside, airside-domestic, airside-international, SHA), level, nearest gates, hours, partner status, source refs (osm_id, place_id, dial_ref), `verified_at`.
  - Partners confirm and correct their own record in the portal. Ops does a monthly walk-through audit at the pilot terminal.
  - Domestic and international airside are separated at T3. A user can only meet someone in a zone both can legally reach, so **zone is a hard matching constraint**.

---

## 9. Recommended partner model for Hopover

### 9.1 Partner types
| Type | Example at DEL T3 | Value to Hopover user | Primary offer | Rev model |
|---|---|---|---|---|
| Café | Concessionaire café brands (TFS / SSP outlets) | Default meet-up spot | "Meet-up Perk": 2 coffees at X% off, or ₹Y off for a matched pair | Commission on redeemed bill (target 8–15% [INFERENCE]) |
| Restaurant / bar | Sit-down F&B, airside bars (21+/25+ per Delhi excise; verify) | Longer layovers | % off bill, complimentary dessert or drink | Commission on redeemed bill |
| Lounge | Encalm (Dom / Intl / Privé) | Premium, quiet meet-up | Discounted paid entry or "+1 guest" pass bought in-app | Affiliate or reseller margin per pass |
| Shop / duty free | DDFS, retail | Gifting, killing time | Pre-order/collect code, % off | Affiliate or commission on redeemed sale |
| Spa / wellness | Airport spas | Long layover | Timed slot booking | Commission per booking |
| Services | Sleeping pods, transit hotel, porter, fast-track, Meet & Greet (DIAL pre-book) | Layover utility | Bookable add-on | Referral fee |
| Travel | Travelpayouts (Kiwi, Aviasales), Booking.com/Agoda/Expedia, MakeMyTrip via Cuelinks | "Next trip together" | Flights, hotels | Affiliate commission on confirmed bookings |

### 9.2 Offer types
1. **Meet-up Perk (core):** unlocked only when two matched users confirm a meeting at that venue. Fixed ₹ off or % off with a cap. One per pair per meeting.
2. **Solo perk:** a weaker offer for any verified traveller in the terminal (acquisition).
3. **Bundle:** for example "2 coffees + snack" fixed price (like a DragonPass set meal).
4. **Prepaid pass:** lounge or spa slot purchased in-app (prepaid voucher model).
5. **Off-peak / capacity fill:** a venue sets time windows (Square-style time periods) when it wants covers.
6. **Sponsored placement:** labelled boost among eligible venues only.
7. **Travel offer cards:** affiliate deep links. Never in chat, only in a "Trips" tab and after a meeting.

### 9.3 Redemption flow (pilot, no POS integration) [INFERENCE]

Default, Mode A ("discount-only, venue collects"). Avoids 9(5) GST and PA complexity:
1. The match confirms the venue. The app shows the perk and a "Redeem at counter" button, active only inside the venue geofence, inside opening hours, and before the earlier user's boarding time.
2. At the counter, the user taps Redeem. A **live redemption screen** appears with venue name, animated seal, rotating 4-digit code (TOTP per venue) and server time.
3. Staff confirm in one of two ways:
   - Type the code into the **Hopover Partner app or web**, or scan a staff-held QR. Bill amount is optional.
   - Or the user enters the **staff PIN**, a per-outlet daily PIN shown in the partner app.
4. Staff apply the discount on their POS as a named discount ("HOPOVER") and take payment through their normal UPI or card.
5. The redemption is logged with the bill amount; staff or the user may enter it, optionally with a bill photo for audits.
6. Monthly: Hopover invoices the venue a commission at 18% GST based on logged redemptions. The venue disputes within N days. Matching against the venue's POS discount report ("HOPOVER" line) does the reconciliation.

Phase 2, Mode B ("pay in app"). Once volume justifies it and legal/CA sign-off is in place:
1. The user pays the bill in the app via **UPI Intent** through Razorpay Route.
2. Route transfers the venue's share to its Linked Account. Settlement is optionally `on_hold_until` T+1 or T+2 for dispute and fraud windows.
3. Hopover keeps commission at source. Monthly GST invoice plus an itemised settlement statement.
4. This mirrors Zomato/District and removes the manual reconciliation of Mode A.

Phase 3: POS adapters (Petpooja, Restroworks, then Toast/Square). The POS validates the Hopover code via the platform API (Toast loyalty pattern) and auto-applies the discount.

### 9.4 Settlement
- **Mode A:** monthly invoice. Pay via UPI autopay or bank transfer. Net-off against any Hopover-funded promo top-ups.
- **Mode B:** Razorpay Route or Cashfree Easy Split.
  - Linked-account KYC: PAN, GSTIN, bank account, FSSAI licence for F&B.
  - T+1/T+2 with a hold window. Refunds and chargebacks adjusted against the next settlement.
  - Stripe Connect for non-India airports.
- **Travel:** affiliate payouts from networks, monthly after confirmation. Revenue recognised only on confirmed or paid.
- **Statements:** every deduction itemised, with no promotional deduction lacking explicit opt-in. This directly answers the Bengaluru restaurant grievances.

### 9.5 Partner portal features (MVP → later)

MVP (web + mobile PWA for counter staff):
- Onboarding:
  - Business details, outlets, GSTIN, PAN, FSSAI, bank.
  - Contract click-through, plus a concessionaire HQ approver role.
- Outlet profile:
  - Terminal, zone (landside / airside-dom / airside-intl), level, nearest gates, hours, photos, price band, "good for conversation" attributes, seating capacity.
- Offer builder:
  - Type, value, cap, days/time windows, daily redemption cap, validity.
  - Locked once live, with a change lead time.
  - Preview of how it looks in the app.
- Staff tools:
  - Redeem by code, QR or PIN; today's redemptions; daily PIN.
  - Staff accounts with roles (owner, manager, cashier).
- Redemptions log and CSV export; dispute flag.
- Monthly statement and GST invoice download; TDS certificate upload.

Later:
- Analytics: redemptions, covers, average bill, peak times, repeat, and conversion from impression to meet-up to redeem.
- Benchmark versus terminal peers (aggregated).
- Capacity signal ("quiet now / busy") and table hold for a matched pair (10-minute hold).
- Sponsored boost purchase with budget and caps; always labelled.
- Payouts dashboard (Mode B); POS integration settings; API keys.
- Multi-airport chain management (SSP / TFS level), approvals workflow.

### 9.6 Phased rollout
- **Phase 0 (pre-launch, 4–6 weeks):**
  - Verify the current DEL T3 F&B operators: TFS licence to 2026-09-30, the GMR Hospitality award, SSP, Devyani.
  - Get DIAL commercial and marketing approval.
  - Seed the venue DB from the DIAL site, OSM and Places.
  - Ops walk-through to tag zone and level.
  - CA opinion on 9(5) and legal opinion on PA.
- **Phase 1 (pilot, DEL T3 domestic airside):**
  - 5–10 venues across 1–2 concessionaires plus Encalm.
  - Mode A redemption; commission only on redeemed perks; Hopover may co-fund the first perks.
  - Travelpayouts plus one hotel program as labelled cards.
  - KPIs: meet-up to redemption rate, venue repeat, fraud rate, staff redemption time (< 15 s).
- **Phase 2:**
  - T3 international airside and other DEL terminals.
  - Mode B in-app pay via Razorpay Route; self-serve portal; sponsored boosts; lounge passes.
  - MakeMyTrip via a network; direct Booking, Agoda and Expedia.
- **Phase 3:**
  - Other Indian airports (BOM, BLR, HYD) via concessionaire group deals (TFS/SSP operate at multiple airports).
  - Petpooja/Restroworks adapters.
- **Phase 4 (global):**
  - Stripe Connect.
  - Partnerships with Servy-style airport marketplaces or Collinson/DragonPass as distribution, rather than signing every venue directly.
  - Toast/Square adapters; per-country tax and ad-disclosure rules.

### 9.7 Open questions / risks
- DIAL exclusivity and marketing rules for third-party promotions inside T3. **[UNCERTAIN]**
- Whether concessionaire POS systems support a named external discount and reporting. **[UNCERTAIN]**
- Alcohol promotion restrictions (Delhi excise, ASCI) for bar offers. **[UNCERTAIN: check before any bar perk]**
- Whether perks for a dating context could look like incentivised meetings. Keep perks venue-centric, and never reward "dates" per se. **[INFERENCE]**
