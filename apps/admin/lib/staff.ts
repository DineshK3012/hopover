'use client';
import type { ValueType } from './format';
import { makeCall, RpcError } from './rpc';
import { supabase } from './supabase';

export { clock, inr, valueText, when, type ValueType } from './format';
export { useAction } from './useAction';

const MESSAGES: Record<string, string> = {
  not_staff: 'This account isn’t staff, or doesn’t have this role.',
  mfa_required: 'Confirm with your authenticator app first.',
  not_authenticated: 'Sign in again.',
  reason_required: 'Write a reason (at least a few words). The person sees a short version.',
  case_closed: 'This case is already closed.',
  no_case: 'That case doesn’t exist.',
};
export { RpcError as StaffError };
export const call = makeCall(supabase, MESSAGES);

export type Role = 'support' | 'moderator' | 'operations' | 'partner_manager' | 'finance' | 'admin';
export type Me = { name: string; roles: Role[]; mfa: boolean };
export type Reason = 'fake_profile' | 'inappropriate_messages' | 'unsafe' | 'under_18' | 'images_of_me' | 'spam_selling' | 'other';
export type CaseState = 'open' | 'in_review' | 'actioned' | 'dismissed' | 'escalated';
export type Decision = 'warn' | 'hide_content' | 'suspend' | 'ban' | 'restore' | 'escalate_legal';

export type CaseRow = {
  case_id: string; ref: string; priority: 0 | 1 | 2; reason: Reason; reports: number; state: CaseState;
  sla_due_at: string; owner: string | null; created_at: string; on_hold: boolean | null;
};
export type Message = { seq: number; from: 'reporter' | 'reported'; kind: string; body: string | null; at: string };
export type CaseDetail = {
  case_id: string; ref: string; priority: 0 | 1 | 2; state: CaseState; sla_due_at: string; created_at: string; closed_at: string | null;
  owner: string | null; mine: boolean;
  account: null | { state: string; on_hold: boolean; verified: boolean; age: number; joined: string; trips: number; prior_actions: number;
    profiles: { intent: 'dating' | 'networking'; gender: string | null }[] };
  reports: { reason: Reason; details: string | null; at: string; messages: Message[]; photo_count: number;
    again: { reason: Reason; at: string; messages: Message[] }[];
    profile: { first_name?: string; headline?: string | null; role_title?: string | null; intent?: string; version?: number;
      prompts?: { q: string; a: string }[] } | null }[];
  trail: { at: string; what: string }[];
};
export type Overview = {
  live: number; live_dating: number; live_networking: number;
  zones: { airport: string; zone: string; label: string; dating: number; networking: number }[];
  matches_today: number; meetups_today: number; open_cases: number; past_target: number; urgent: number;
  checkins: { great: number; fine: number; unsafe: number };
  recent: { at: string; who: string; action: string; target: string }[];
};

export const me = () => call<Me>('me');
export const overview = () => call<Overview>('overview');
export const cases = (tab: string, search: string) => call<CaseRow[]>('cases', { p_tab: tab, p_search: search || null });
export const caseDetail = (id: string) => call<CaseDetail>('case', { p_case: id });
export const takeCase = (id: string) => call<void>('take_case', { p_case: id });
export const decide = (id: string, kind: Decision, reason: string, tell: boolean) =>
  call<void>('decide', { p_case: id, p_kind: kind, p_reason: reason, p_tell_reporter: tell });
export const dismiss = (id: string, reason: string) => call<void>('dismiss', { p_case: id, p_reason: reason });

/** The case's evidence photos, as 5-minute links. The reveal is logged before any link is made. */
export async function casePhotos(id: string): Promise<string[]> {
  const keys = await call<string[]>('case_photos', { p_case: id });
  if (!keys.length) return [];
  const { data } = await supabase.storage.from('profile-photos').createSignedUrls(keys, 300);
  return (data ?? []).flatMap((d) => (d.signedUrl ? [d.signedUrl] : []));
}

export const REASONS: Record<Reason, string> = {
  under_18: 'Under 18', images_of_me: 'Reporter’s photos', unsafe: 'Made me feel unsafe', inappropriate_messages: 'Inappropriate messages',
  fake_profile: 'Fake profile', spam_selling: 'Spam or selling', other: 'Something else',
};

/** "3 h 12 m", "42 m", or "past target by 8 m". */
export function timeLeft(iso: string, now: number): { text: string; late: boolean } {
  const ms = new Date(iso).getTime() - now;
  const m = Math.round(Math.abs(ms) / 60000);
  const t = m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} m` : `${m} m`;
  return ms < 0 ? { text: `past by ${t}`, late: true } : { text: t, late: false };
}
/** How long ago: "18 min", "2 h". */
export function ago(iso: string, now: number): string {
  const m = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60000));
  return m >= 60 ? `${Math.floor(m / 60)} h` : `${m} min`;
}

// ---------------------------------------------------------------- support, complaints, places (PR 14)
Object.assign(MESSAGES, {
  lookup_too_short: 'Search by the full phone number or the short account id (like #8B7C).',
  no_account: 'No such account, or it’s outside your airports.',
  outcome_required: 'Write what you did and what you told the person.',
  already_acknowledged: 'Already acknowledged.', already_resolved: 'Already resolved.',
  bad_name: 'Give the venue a name (2 to 60 characters).', bad_walk: 'Walk time is 0 to 30 minutes.',
  bad_min_age: 'Minimum age is 0, 18, 21 or 25.', bad_hours: 'Check the hours: days 0–6 (Sun–Sat), times like 07:00.',
  bad_closure: 'Pick a closure that ends later than it starts, within 90 days.', closure_overlaps: 'That overlaps another closure.',
  duplicate_hours: 'Two rows have the same day and opening time. Remove one.',
  bad_label: 'Zone labels are 1 to 40 characters.', no_zone: 'That zone is outside your airports.',
});

export type Found = { account_id: string; ref: string; first_name: string; phone: string | null; state: string; joined: string };
export type AccountView = {
  account_id: string; ref: string; first_name: string; phone: string | null; state: string; on_hold: boolean; verified: boolean;
  age: number; joined: string; deletion_requested_at: string | null; house_rules_version: number | null;
  profiles: { intent: string; visible: boolean; completeness: number; photos: number }[];
  trips: { airport: string; terminal: string; at: string; state: string }[];
  matches: number; reports_about: number; reports_made: number;
  actions: { at: string; kind: string; until: string | null; reason: string }[];
  open_cases: string[]; requests: { kind: string; state: string; at: string }[];
};
export const lookup = (q: string) => call<Found[]>('lookup', { p_query: q });
export const account = (id: string) => call<AccountView>('account', { p_account: id });
export const isTester = (id: string) => call<boolean>('is_tester', { p_account: id });
export const setTester = (id: string, on: boolean) => call<void>('set_tester', { p_account: id, p_on: on });

export type GrievanceKind = 'intimate_or_impersonation' | 'unlawful_content' | 'other';
export type GrievanceRow = {
  id: string; kind: GrievanceKind; received_at: string; acknowledge_by: string; act_by: string;
  acknowledged_at: string | null; resolved_at: string | null; outcome: string | null; account_ref: string | null; preview: string;
};
export type Grievance = GrievanceRow & { contact: string; details: string; account_id: string | null; trail: { at: string; what: string }[] };
export const GRIEVANCE_KINDS: Record<GrievanceKind, string> = {
  intimate_or_impersonation: 'Intimate images or impersonation · 2 h', unlawful_content: 'Unlawful content · 36 h', other: 'Other · 7 days',
};
export const grievances = (tab: string) => call<GrievanceRow[]>('grievances', { p_tab: tab });
export const grievance = (id: string) => call<Grievance>('grievance', { p_id: id });
export const acknowledgeGrievance = (id: string) => call<void>('acknowledge_grievance', { p_id: id });
export const resolveGrievance = (id: string, outcome: string) => call<void>('resolve_grievance', { p_id: id, p_outcome: outcome });

export type Hours = { dow: number; opens: string; closes: string };
export type Venue = {
  id: string; name: string; category: string; landmark: string | null; walk: number; min_age: number;
  public: boolean; meetups: boolean; active: boolean; hours: Hours[]; closures: { from: string; to: string; reason: string | null }[];
};
export type Zone = { id: string; code: string; label: string; side: string; pax_area: string; venues: Venue[] };
export type Airport = { id: string; iata: string; name: string; tz: string; is_test: boolean;
  terminals: { id: string; code: string; name: string; zones: Zone[] }[] };
export const places = () => call<Airport[]>('places');
export const saveVenue = (v: Partial<Venue> & { zone_id: string }) => call<string>('save_venue', { p: v });
export const saveHours = (venue: string, hours: Hours[]) => call<void>('save_hours', { p_venue: venue, p_hours: hours });
/** from and to are the airport's local time, as a datetime-local field gives them ("2027-01-05T14:00"). */
export const closeVenue = (venue: string, fromLocal: string, toLocal: string, reason: string) =>
  call<void>('close_venue', { p_venue: venue, p_from_local: fromLocal, p_to_local: toLocal, p_reason: reason });
export const saveZoneLabel = (zone: string, label: string) => call<void>('save_zone_label', { p_zone: zone, p_label: label });
export const CATEGORIES = ['cafe', 'restaurant', 'bar', 'lounge', 'retail', 'wellness', 'service', 'landmark'] as const;
export const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];


// ---------------------------------------------------------------- partners and offers (PR 19)
Object.assign(MESSAGES, {
  bad_partner_name: 'Give the brand (2–60 characters) and the legal name.', bad_email: 'Check the email address.',
  bad_kind: 'Pick what kind of partner this is.', bad_fee: 'The fee per redemption is ₹0 to ₹1000.', no_partner: 'That partner doesn’t exist.',
  venue_taken: 'That place already belongs to another partner. Unlink it there first.', bad_role: 'Pick owner, manager or cashier.',
  bad_outlets: 'Pick places that belong to this partner.', staff_email: 'That email belongs to Hopover staff. Use a separate email for the counter.',
  no_offer: 'That offer doesn’t exist.', bad_title: 'Titles are 3 to 60 characters, like “2 coffees for ₹199”.',
  bad_scope: 'Pick who the offer is for.', bad_value: 'Check the value: a percent is 1–90, an amount is more than ₹0.',
  bad_dates: 'The offer needs an end later than its start, and still to come.', offer_locked: 'Pause the offer before changing it.',
  bad_step: 'That step doesn’t apply to the offer as it is now.', note_required: 'Write a note for the partner.',
});

export type PartnerUser = { email: string; role: 'owner' | 'manager' | 'cashier'; venue_ids: string[] | null; pending: boolean };
export type Partner = {
  id: string; legal_name: string; brand_name: string; kind: string; billing_email: string; contract_ref: string | null;
  per_redemption_inr: string | null; kyc_state: string; state: string; venue_ids: string[]; users: PartnerUser[];
  offers: { live: number; waiting: number; all: number };
};
export type PartnerVenue = { id: string; name: string; where: string; partner_id: string | null };
export const partners = () => call<{ partners: Partner[]; venues: PartnerVenue[] }>('partners');
export const savePartner = (p: Record<string, unknown>) => call<string>('save_partner', { p });
export const setPartnerVenue = (partner: string, venue: string, on: boolean) => call<void>('set_partner_venue', { p_partner: partner, p_venue: venue, p_on: on });
export const invitePartnerUser = (partner: string, email: string, role: string, venues: string[]) =>
  call<void>('invite_partner_user', { p_partner: partner, p_email: email, p_role: role, p_venues: venues });
export const removePartnerUser = (partner: string, email: string) => call<void>('remove_partner_user', { p_partner: partner, p_email: email });

export type OfferState = 'draft' | 'pending_review' | 'live' | 'paused' | 'ended' | 'rejected';
export type OfferScope = 'meetup_pair' | 'traveller' | 'hopover_perk';
export type OfferHours = { dow: number[]; from: string; to: string };
export type Offer = {
  id: string; partner_id: string; partner: string; scope: OfferScope; title: string; terms: string; value_type: ValueType; value: number | null;
  min_spend: number | null; max_discount: number | null; intents: ('dating' | 'networking')[]; valid_from: string; valid_to: string;
  hours: OfferHours[] | null; per_user_limit: number; daily_cap: number | null; total_cap: number | null; funded_by: 'partner' | 'hopover';
  fee: { type: string; inr?: number; pct?: number }; featured: boolean; state: OfferState; version: number; review_note: string | null;
  updated_at: string; created_at: string; venue_ids: string[]; venues: string[]; issued: number; redeemed: number;
};
export type OfferDetail = Offer & { checks: { ok: boolean; text: string }[]; partner_stats: { approved: number; offers: number; redemptions_30d: number } };
export type OfferAction = 'submit' | 'approve' | 'changes' | 'reject' | 'pause' | 'resume' | 'end';
export const offers = (tab: string) => call<Offer[]>('offers', { p_tab: tab });
export const offer = (id: string) => call<OfferDetail>('offer', { p_id: id });
export const saveOffer = (p: Record<string, unknown>) => call<string>('save_offer', { p });
export const offerAction = (id: string, action: OfferAction, note?: string) => call<void>('offer_action', { p_id: id, p_action: action, p_note: note ?? null });

export const SCOPES: Record<OfferScope, string> = { meetup_pair: 'Meetup perk', traveller: 'Traveller offer', hopover_perk: 'Hopover perk' };
/** The steps each state allows (staff.offer_action); "changes" and "reject" need a note for the partner. */
export const OFFER_STEPS: Record<OfferState, OfferAction[]> = {
  pending_review: ['changes', 'approve', 'reject'], draft: ['submit', 'end'], rejected: ['submit', 'end'],
  live: ['pause', 'end'], paused: ['resume', 'end'], ended: [],
};
export const STEP_LABEL: Record<OfferAction, string> = {
  submit: 'Send for review', approve: 'Approve', changes: 'Ask for changes', reject: 'Reject', pause: 'Pause', resume: 'Resume', end: 'End offer',
};
export const NEEDS_NOTE: OfferAction[] = ['changes', 'reject'];
export const OFFER_STATES: Record<OfferState, string> = {
  draft: 'Draft', pending_review: 'Waiting', live: 'Live', paused: 'Paused', ended: 'Ended', rejected: 'Rejected',
};
/** "Mon–Fri 17:00–21:00" for the offer's hours, or "Whenever the place is open". */
export function hoursText(h: OfferHours[] | null): string {
  if (!h?.length) return 'Whenever the place is open';
  return h.map((x) => `${x.dow.map((d) => DAYS[d]).join(', ')} ${x.from}–${x.to}`).join(' · ');
}
