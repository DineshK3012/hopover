// Your privacy choices and your account: consents, data export, pause and delete (HOP-110/111/112).
import { rpc } from './api';

const MESSAGES: Record<string, string> = {
  consent_required: 'Check-in location is needed to use Hopover. You can delete your account instead.',
  bad_consent: 'That choice didn’t save. Try again.',
  bad_reason: 'Pick a reason first.',
  not_paused: 'Your account isn’t paused.',
  account_not_active: 'This account can’t do that right now.',
};
const call = <T>(fn: string, args?: Record<string, unknown>) => rpc<T>(fn, args, MESSAGES);

export type Purpose = 'location_checkin' | 'selfie_verification' | 'personalisation' | 'analytics' | 'marketing';
export type Consent = { purpose: Purpose; granted: boolean; required: boolean; changed_at: string | null };
export const myConsents = () => call<Consent[]>('my_consents');
export const setConsent = (purpose: Purpose, granted: boolean) => call<void>('set_consent', { p_purpose: purpose, p_granted: granted });

export type ExportRequest = { id: string; state: 'requested' | 'preparing' | 'ready' | 'sent'; created_at: string; expires_at: string | null };
export const myExport = () => call<ExportRequest[]>('my_export').then((r) => r[0] ?? null);
export const requestExport = () => call<string>('request_export');
export const cancelExport = () => call<void>('cancel_export');

export const pauseAccount = () => call<void>('pause_account');
export const resumeAccount = () => call<void>('resume_account');

export type LeaveReason = 'met_someone' | 'not_enough_people' | 'too_many_notifications' | 'privacy' | 'not_travelling' | 'other';
export type Closed = { erase_by: string; reports_kept_until: string | null };
export const requestDeletion = (reason: LeaveReason, details: string) =>
  call<void>('request_deletion', { p_reason: reason, p_details: details || null });
export const closedAccount = () => call<(Closed & { closed_at: string })[]>('closed_account').then((r) => r[0] ?? null);
