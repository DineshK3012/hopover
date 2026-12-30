# Plan: the staff console (moderation first)

Status: **approved** (separate apps/admin, email code + authenticator app, moderation first). PR #13 merged; PR #14 built. Two PRs:
- **PR #13** (`feat/staff-console`): staff sign-in with MFA, roles, audit, the Overview, the Moderation queue and the Case view.
- **PR #14** (`feat/staff-support`): Support lookup, the Complaints queue with legal deadlines, and the Airports, zones and venues editor.

## Why this is next
Travellers can already report, block and auto-hide, and every report opens a safety case with a target time. But no one can work those cases: there is no screen for staff. A pilot with real people can't run without it, so it comes before perks and partners.

## 1. Requirements

| Story | What it does | PR |
|---|---|---|
| HOP-140 Staff sign-in, MFA, roles and audit | Staff sign in, must use a second factor, act only within their role; every read and action is logged with a reason | 13 |
| HOP-141 Moderation queue and case view | Work reports by priority and time left, see the attached evidence, decide, tell the reporter | 13 |
| HOP-144 Support lookup | Find an account by masked phone, see its state and history (no chats) | 14 |
| HOP-146 Complaints queue | Formal complaints with their 24 h acknowledge and resolve-by deadlines | 14 |
| HOP-142 Airports, zones and venues editor | Edit terminals, zones, venues and opening hours | 14 |

Kit boards: Admin-overview, Admin-moderation, Admin-case, Admin-venues, Consoles. Security rules: docs/06-security-privacy-safety.md (T11 insider abuse: no chat access without a case, case-scoped evidence only, every read audited, MFA, least privilege).

## 2. Design

### Where it lives
A new Next.js app, **`apps/admin`**, next to `apps/web` (the share page). Same design tokens, a desktop layout from the kit (left nav, wide tables). It is never public: it runs on its own domain behind staff sign-in. **See question 1.**

### Sign-in and roles (HOP-140)
- **Sign in with an email code** (Supabase Auth), then **an authenticator app** (Supabase's built-in TOTP second factor). Every staff function refuses a session that hasn't passed the second factor (`aal2`). **See question 2.**
- Roles come from `ops.staff` (support, moderator, operations, partner_manager, finance, admin), optionally scoped to airports. A `staff.*` schema holds the console's functions; each checks role, airport scope and the second factor, and writes `ops.audit_events` with who, what and why.
- Travellers' `api.*` functions are untouched; staff can't call them as staff, and travellers can't call `staff.*`.
- A script `pnpm add-staff <email> <roles>` creates a staff member locally (no sign-up page).

### Overview (kit Admin-overview)
Counts only, nothing that locates a person: live travellers per zone, matches and meetups today, open reports and how many are past target, meetup check-ins (great / fine / felt unsafe), and the latest staff actions.

### Moderation queue (kit Admin-moderation)
- Open cases sorted by priority, then time left; tabs Open · Mine · Escalated · Closed; search by case or short account id.
- Each row: priority, reason, short account id (#8F21), number of reports, time left (past target shows clearly), owner, age.
- A side panel previews the selected case.

### Case view (kit Admin-case)
- The reported account: short id, age, intent, verified, prior actions, current state (for example hidden pending review). Never the reporter's identity.
- **Evidence**: only what the report attached (the message snapshot and the profile version at report time). Photos stay blurred until "Show photos", which is logged.
- **Decision**: Warn, Hide content, Suspend 7 days, Ban (account and phone; no face data), or Restore (clear the hold). A reason is required; the person sees a short version. Optionally tell the reporter an action was taken (no names), and escalate to the legal process.
- **Audit trail** for the case: report filed, auto-hide, who took it, who viewed evidence, decisions.
- Decisions run in one database function each, so the account state, the safety hold, the ban list, the case state and the audit stay consistent. The reporter's "Your reports" status in the app updates from it.

## 3. Left out, and why
- **Google Workspace sign-in for staff:** needs a Workspace domain; email code plus authenticator app until then. **See question 2.**
- **Hardware security keys:** come with Workspace SSO.
- **Photo classifier queue** (the kit's "Photo flagged by classifier" rows) and **CSAM hash matching** (HOP-094): need the moderation vendor.
- **Partners, offer review, finance:** with the perks work.
- **Hosting:** the console runs locally until hosted Supabase and a staff domain exist.

## 4. How it will be checked
- `pnpm db:test`: every `staff.*` function refuses travellers, anon, staff without the role, staff outside their airports and sessions without the second factor; each decision updates account, hold, ban list, case and audit together; evidence reads are logged; the reporter's status changes.
- Typecheck, lint; `/code-review` and `/simplify`, then fix and retest.
- In the browser: add a staff member, sign in with a code and an authenticator app, file a report as Ryan in the simulator, work it in the console (take, view evidence, suspend), and see Mila's "Your reports" change and Ryan's account hidden.

## 5. Questions
1. **Separate app:** put the console in a new `apps/admin`, not inside `apps/web`? (Recommended: yes, so the public share site never ships staff code.)
2. **Staff sign-in for now:** email code plus an authenticator app, with Google Workspace SSO later? (Recommended: yes.)
3. **Order:** moderation first (PR #13), then support, complaints and venues (PR #14)? (Recommended: yes.)
