// Meetups (HOP-080…083). The server decides which places fit both trips, and checks again on accept.
import { ApiError, rpc, type Intent } from './api';
import { withPhotoUrls } from './photos';

export type MeetupState = 'proposed' | 'confirmed' | 'cancelled' | 'completed' | 'expired';
export type Meetup = {
  meetup_id: string; match_id: string; state: MeetupState; version: number; starts_at: string; ends_by: string;
  /** You suggested it. */
  mine: boolean; intent: Intent;
  /** The airport's time zone: meetup times are shown in it. */
  tz: string;
  /** Your own walk there. */
  walk_min: number;
  venue: { name: string; category: string; landmark: string | null; zone_code: string };
  me: { photo: string | null; photoUrl?: string };
  other: { first_name: string; photo: string | null; photoUrl?: string };
  /** The shared perk, when the place had a meetup offer (HOP-121). */
  voucher: { voucher_id: string; title: string; state: 'issued' | 'redeemed' } | null;
};
export type Place = {
  venue_id: string; name: string; category: string; landmark: string | null; zone_code: string; seating_note: string | null;
  walk_min: number; open_now: boolean;
  /** Start times that fit, in minutes from now: 0, 15, 30. */
  slots: number[];
  /** A meetup offer running there now, e.g. "15% off for two". Never moves a place up. */
  offer: string | null;
};
export type Outcome = 'great' | 'fine' | 'unsafe';

const MESSAGES: Record<string, string> = {
  meetup_does_not_fit: 'That place or time no longer fits both of your trips. Pick another.',
  stale_proposal: 'The suggestion changed. Look at the new one.',
  not_allowed: 'You suggested this one, so the other person accepts it.',
  not_a_member: 'This meetup isn’t available.',
  chat_closed: 'This chat has ended.',
  not_shareable: 'You can share a meetup once it’s confirmed.',
  too_early: 'You can check in once the meetup has started.',
};
const call = <T>(fn: string, args?: Record<string, unknown>) => rpc<T>(fn, args, MESSAGES);
export const isStale = (e: unknown) => e instanceof ApiError && (e.code === 'stale_proposal' || e.code === 'meetup_does_not_fit');

async function withFaces(m: Meetup | null): Promise<Meetup | null> {
  if (!m) return null;
  const [[me], [other]] = await Promise.all([withPhotoUrls([m.me ?? { photo: null }]), withPhotoUrls([m.other])]);
  return { ...m, me: me!, other: other! };
}

export const meetupOptions = (match: string) => call<Place[]>('meetup_options', { p_match: match });
/** For an empty sheet: whether anything is open now, and when the next place opens (airport time). */
export const nextOpening = (match: string) =>
  call<{ open_now: boolean | null; opens_at: string | null; tz: string } | null>('next_opening', { p_match: match });
/** `inMinutes`: one of the place's slots (0, 15, 30). */
export const proposeMeetup = (match: string, venue: string, inMinutes: number) =>
  call<Meetup>('propose_meetup', { p_match: match, p_venue: venue, p_starts_at: new Date(Date.now() + inMinutes * 60_000).toISOString() });
export const acceptMeetup = (m: Pick<Meetup, 'meetup_id' | 'version'>) => call<string | null>('accept_meetup', { p_meetup: m.meetup_id, p_version: m.version });
export const cancelMeetup = (id: string) => call<void>('cancel_meetup', { p_meetup: id });
export const meetup = async (id: string) => (await withFaces(await call<Meetup>('meetup', { p_meetup: id })))!;
export const currentMeetup = async (match: string) => withFaces(await call<Meetup | null>('current_meetup', { p_match: match }));
export const nextMeetup = async () => withFaces(await call<Meetup | null>('next_meetup'));
/** Only its id is used (the check-in screen loads the meetup itself), so no photos are signed. */
export const pendingCheckin = () => call<Meetup | null>('pending_checkin');
export const meetupCheckin = (id: string, outcome: Outcome, rating: number | null, note: string) =>
  call<void>('meetup_checkin', { p_meetup: id, p_outcome: outcome, p_rating: rating, p_note: note.trim() || null });

// ---------------------------------------------------------------- sharing with a trusted contact (HOP-082)
const WEB_URL = (process.env.EXPO_PUBLIC_WEB_URL ?? '').replace(/\/$/, '');
const link = (token: string) => `${WEB_URL}/m/${token}`;
/** Turns your link on (a new one after you'd stopped) and returns it; the page needs no app or sign-in. */
export const shareMeetup = async (id: string) => link(await call<string>('share_meetup', { p_meetup: id }));
/** Your link if it's on, without turning anything on. */
export const myShare = async (id: string) => { const t = await call<string | null>('my_share', { p_meetup: id }); return t ? link(t) : null; };
export const stopSharing = (id: string) => call<void>('stop_sharing', { p_meetup: id });
