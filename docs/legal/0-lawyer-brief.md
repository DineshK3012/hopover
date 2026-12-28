# Lawyer brief

Prepared 16 Dec 2026 · for review with the five drafts

**These are working drafts written by an AI assistant, not legal advice. Don't publish them until an Indian technology and privacy lawyer has approved them.** The time limits and retention rules below were checked on 16 Dec 2026. The sources are at the end.

Hopover is a phone app for adults in the same airport terminal. They match for dating or networking, chat, and can meet at a public café. The pilot is at Delhi T3. Café and lounge partners fund discount vouchers, and Hopover invoices them a commission.

**Timing matters.** If week 1 of the plan is 15 Dec 2026, the pilot starts around 11 May 2027. The main duties under the data-protection rules are due to start on **13 May 2027**, so the app must meet them from day one.

## 1. Where the app and the law didn't match

On 16 Dec 2026 the app screens, database design and backlog were updated to follow the drafts. The app itself isn't built yet, so "changed" means the design and the demo. **Please confirm each reading of the law.**

| # | What the app or plan said | The problem | Where it stands |
|---|---|---|---|
| 1 | Deleted accounts were "erased within 30 days" | IT Rules 3(1)(h): registration details must be kept for 180 days after an account closes. DPDP Rule 8(3) adds at least one year for some records | **Changed.** Profile, photos and chats go within 30 days. Registration details are locked for 180 days. Both deletion screens say so |
| 2 | Safety reports were kept for 90 days | IT Rules 3(1)(g): removed content and its records must be kept for 180 days | **Changed** to 180 days on the screens and in the database design |
| 3 | Complaints were resolved in 15 days | Cut to 7 days from 20 Feb 2026. Other limits are now 36 hours, 2 hours and 3 hours (court or government orders) | **Changed.** A new complaint screen shows the limits, and the database design sets each deadline |
| 4 | Moderators worked during pilot hours only | A 2-hour limit for intimate images applies at any hour | **Planned.** Reported photos of the reporter are hidden at once, and the plan has someone on call day and night. You still need to staff this |
| 5 | A ban also covered the person's "selfie match" | Recognising a banned face needs stored face data, but we promise to delete the selfie | **Changed.** Bans no longer use faces |
| 6 | Location was used "only while Hopover is open" | Emergency sharing can run in the background for up to 2 hours. Google Play also needs a declaration for this | **Changed.** The permission and privacy screens state the exception. The Play declaration is still to do |
| 7 | Analytics were "anonymous usage" | The tool uses a random ID per person, so the data isn't truly anonymous | **Changed** to "Linked to a random ID, never your name" |
| 8 | English and Hindi only | IT Rules 3(1)(a) and DPDP Act s.5(3) refer to English or any of the 22 scheduled languages, at the user's choice | **Open.** Please advise how far this goes for a pilot |
| 9 | Users accepted the rules once | Users must now be reminded at least every three months | **Changed.** A reminder screen is designed and in the backlog |
| 10 | Deletion was only in the app | Google Play also wants a web link for deleting an account | **Changed.** The web page is designed and in the backlog. It lists what is erased and what is kept |
| 11 | No way to name a nominee | DPDP gives people the right to nominate someone | **Changed.** By email for the pilot, with a note in the Privacy centre |

## 2. Questions for the lawyer

1. Does DPDP Rule 8(3), the one-year minimum, cover profile data and messages of a deleted account, or only processing logs? Commentators disagree.
2. Is consent the right basis for everything in the table in the Privacy policy, or can some of it rest on a "legitimate use" under s.7 of the Act?
3. Are date of birth plus a selfie check enough to show that users are adults?
4. Does the preference for who to meet, which can reveal sexual orientation, need extra protection under Indian law?
5. Can we keep scrambled phone and device codes of banned users for 3 years?
6. Do vouchers make Hopover an e-commerce marketplace under the consumer rules, and what must we then publish?
7. Liability: what cap is enforceable, and how should we word the risk of meeting strangers and of missing a flight?
8. Disputes: courts only, or arbitration? Is New Delhi right?
9. Do foreign travellers at T3 bring in EU, UK or US law during the pilot?
10. CERT-In: which incidents must be reported within 6 hours, and what logs must we keep?
11. Which terms do Apple and Google need us to add?
12. Trademark: there is a live "HopOver" meetup app. What is the risk of using the name?

## 3. What you need to fill in

- [ ] Company legal name, registration number and registered address (set up the company first if there isn't one)
- [ ] Grievance Officer: full name, email, phone and an address in India
- [ ] Child-safety contact: Google requires a named individual
- [ ] Privacy contact: name and email
- [ ] Website domain and the email addresses: support, privacy, grievance, child safety, law enforcement
- [ ] Email provider, flight-data provider and backup period, once they are chosen
- [ ] Effective date

The drafts assume the suggested answers to decisions D1–D10. They change if you choose otherwise, mainly on D3 (emergency sharing), D4 (age checks), D5 (same-flight boost) and D6 (vouchers).

## 4. Where each page must appear

| Page | In the app | On the web | Stores |
|---|---|---|---|
| Terms of use | Welcome, Settings | Yes | Apple and Google listings |
| Privacy policy | Welcome, Settings, Privacy centre | Yes | Both listings, must match the data forms |
| Community rules | House rules step, Settings | Yes | Useful for app review |
| Child safety standards | Safety centre | Yes, public and without login | Link in Play Console |
| Grievance and contact | Help centre, Settings | Yes, easy to find from the home page | Contact details for Apple rule 1.2 |

## 5. Sources and how sure we are

- **Read in the official text (MeitY, version updated to April 2023):** IT Rules 3(1)(a), (b), (g), (h), rule 3(2) and the 30-day appeal in rule 3A. [IT Rules 2021](https://www.meity.gov.in/static/uploads/2024/02/Information-Technology-Intermediary-Guidelines-and-Digital-Media-Ethics-Code-Rules-2021-updated-06.04.2023-.pdf)
- **From law-firm summaries, not the gazette:** the February 2026 time limits and the three-month reminder. [Shardul Amarchand Mangaldas](https://www.amsshardul.com/wp-content/uploads/2026/02/Legislative-Update-IT-Rules-Amendment.pdf), [Khaitan & Co](https://www.khaitanco.com/thought-leadership/MeitY-notifies-the-IT-Amendment-Rules-2026), [S.S. Rana & Co](https://ssrana.in/articles/government-notifies-information-technology-amendment-rules-2026/)
- **From an unofficial copy of the text:** DPDP [Rule 3](https://www.dpdpa.com/dpdparules/rule3.html) and [Rule 8](https://www.dpdpa.com/dpdparules/rule8.html), and the Act's [section 5](https://www.dpdpa.com/dpdpa2023/chapter-2/section5.html). The 13 May 2027 date comes from a [Legal500 article](https://www.legal500.com/intelligence/india/privacy/data-retention-and-deletion-under-the-dpdp-act-how-long-can-businesses-retain-personal-data-in-india).
- **Read directly:** [Google Play child safety standards](https://support.google.com/googleplay/android-developer/answer/14747720) and [Apple guideline 1.2](https://developer.apple.com/app-store/review/guidelines/).
- **Not checked, please confirm:** the CERT-In 6-hour rule, POCSO reporting steps, the right to nominate, helpline numbers, and any change to the IT Rules after February 2026. One news report about takedown times could not be opened.
