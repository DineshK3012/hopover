'use client';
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
export const clock = (iso: string) => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
