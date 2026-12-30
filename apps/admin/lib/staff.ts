'use client';
import { useState } from 'react';

import { supabase } from './supabase';

const MESSAGES: Record<string, string> = {
  not_staff: 'This account isn’t staff, or doesn’t have this role.',
  mfa_required: 'Confirm with your authenticator app first.',
  not_authenticated: 'Sign in again.',
  reason_required: 'Write a reason (at least a few words). The person sees a short version.',
  case_closed: 'This case is already closed.',
  no_case: 'That case doesn’t exist.',
};
export class StaffError extends Error { constructor(public code: string, message: string) { super(message); } }

export async function call<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new StaffError(error.message, MESSAGES[error.message] ?? 'Something went wrong. Try again.');
  return data as T;
}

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
/** "30 Dec, 14:05", in a given time zone (an airport's) or the browser's. */
export const when = (iso: string, tz?: string) =>
  new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: tz });
export const clock = (iso: string) => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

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

/** Runs one action with busy and error state (the console's buttons). */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (job: () => Promise<unknown>) => {
    setBusy(true); setError(null);
    try { await job(); return true; } catch (e) { setError((e as Error).message); return false; } finally { setBusy(false); }
  };
  return { busy, error, setError, run };
}
