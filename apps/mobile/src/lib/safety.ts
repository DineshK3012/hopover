// Report, unmatch and blocked people (HOP-091, HOP-073, HOP-090). Reporting never tells the other person.
import { rpc } from './api';
import { supabase } from './supabase';

export type Reason = 'fake_profile' | 'inappropriate_messages' | 'unsafe' | 'under_18' | 'images_of_me' | 'spam_selling' | 'other';
/** The kit's six reasons plus "uses my photos" (FR-08.2, 08.7). */
export const REASONS: { value: Reason; label: string }[] = [
  { value: 'fake_profile', label: 'Fake profile' },
  { value: 'inappropriate_messages', label: 'Inappropriate messages' },
  { value: 'unsafe', label: 'Made me feel unsafe' },
  { value: 'under_18', label: 'Under 18' },
  { value: 'images_of_me', label: 'Uses my photos or pretends to be me' },
  { value: 'spam_selling', label: 'Spam or selling' },
  { value: 'other', label: 'Something else' },
];
export const reasonLabel = (r: Reason) => REASONS.find((x) => x.value === r)?.label ?? 'Report';

export type MyReport = { report_id: string; reason: Reason; sent_at: string; status: 'received' | 'in_review' | 'action_taken' | 'closed' };
export type Blocked = { block_id: string; first_name: string; blocked_at: string };

const MESSAGES: Record<string, string> = {
  bad_target: 'You can’t report this profile.',
  details_too_long: 'Keep the details under 1000 characters.',
  not_found: 'That block is already gone.',
};
const call = <T>(fn: string, args?: Record<string, unknown>) => rpc<T>(fn, args, MESSAGES);

export const report = (profileId: string, reason: Reason, details: string, alsoBlock: boolean) =>
  call<string>('report', { p_profile: profileId, p_reason: reason, p_details: details, p_also_block: alsoBlock });
export const myReports = () => call<MyReport[]>('my_reports');
export const unmatch = (matchId: string) => call<void>('unmatch', { p_match: matchId });
export const blockedPeople = () => call<Blocked[]>('blocked_people');
export const unblock = (blockId: string) => call<void>('unblock', { p_block: blockId });

export type HelpDesk = {
  kind: 'airport_police' | 'info' | 'medical' | string; landmark: string; zone_code: string; walk_min: number; phone: string | null;
  country: string; emergency_number: string | null;
};
// The last desk seen is kept on the phone (localStorage is backed by SQLite here), so the Emergency
// screen still shows it with no signal, even after a restart. Cleared on sign-out.
const DESK_KEY = 'hopover.helpDesk';
supabase.auth.onAuthStateChange((event) => { if (event === 'SIGNED_OUT') localStorage.removeItem(DESK_KEY); });
const savedDesk = (): HelpDesk | null => { try { return JSON.parse(localStorage.getItem(DESK_KEY) ?? 'null') as HelpDesk | null; } catch { return null; } };

/** The nearest help desk for your trip (police first), or the last one seen when offline. */
export async function helpDesk(): Promise<HelpDesk | null> {
  try {
    const d = (await call<HelpDesk[]>('help_desk'))[0] ?? null;
    if (d) localStorage.setItem(DESK_KEY, JSON.stringify(d)); else localStorage.removeItem(DESK_KEY);
    return d;
  } catch { return savedDesk(); }
}
export const deskName = (d: HelpDesk) =>
  d.kind === 'airport_police' ? 'Airport police help desk' : d.kind === 'medical' ? 'Medical desk' : 'Information desk';
