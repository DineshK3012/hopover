// The deck, the profile view, likes, passes and blocks. Everything goes through `api.*` functions,
// which decide who you may see; photos are opened with short-lived signed links.
import { randomUUID } from 'expo-crypto';

import { rpc, type Fix, type Intent } from './api';
import { signPhotos } from './photos';

export type DeckCard = {
  profile_id: string; first_name: string; age: number | null; headline: string | null; verified: boolean;
  zone_code: string; overlap_min: number; free_label: string; score: number;
  main_photo: string | null; photo_count: number; role_title: string | null; industry: string | null;
  prompt_label: string | null; prompt_answer: string | null;
  /** Signed link for main_photo. */
  photo?: string;
};

export type ProfileCard = {
  profile_id: string; intent: Intent; first_name: string;
  /** You're already matched with them (so there's nothing to like or pass). */
  matched: boolean; age: number | null; headline: string | null; home_city: string | null;
  /** Where they are now; null on your own preview when you're not checked in. */
  verified: boolean; zone_code: string | null; zone_label: string | null; side: 'landside' | 'airside' | null; free_label: string | null;
  role_title: string | null; industry: string | null; company: string | null; can_help_with: string[]; looking_for: string[];
  photos: { id: string; key: string; version: number; url?: string }[];
  prompts: { id: string; version: number; label: string; answer: string }[];
};

/** What a like points at: the whole profile, one photo or one prompt. */
export type LikeTarget =
  | { kind: 'profile' }
  | { kind: 'photo'; id: string; version: number; url?: string }
  | { kind: 'prompt'; id: string; version: number; label: string; answer: string };

const MESSAGES: Record<string, string> = {
  no_live_session: 'Your trip has ended. Check in again to see who’s here.',
  intent_not_live: 'That mode isn’t on for this trip. If you hid it, turn on “Show me” in Settings.',
  profile_hidden: 'Your profile for this mode is hidden. Turn on “Show me” in Settings to send likes.',
  no_profile_for_intent: 'Set up that profile first.',
  not_available: 'They’re no longer around.',
  daily_like_cap: 'That’s a lot of likes for one day. Try again tomorrow.',
  location_inaccurate: 'Your location is too rough right now. Move near a window and try again.',
};

const call = <T>(fn: string, args?: Record<string, unknown>) => rpc<T>(fn, args, MESSAGES);

export async function discover(intent: Intent): Promise<DeckCard[]> {
  const rows = await call<DeckCard[]>('discover', { p_intent: intent });
  const urls = await signPhotos(rows.flatMap((r) => (r.main_photo ? [r.main_photo] : [])));
  return rows.map((r) => ({ ...r, photo: r.main_photo ? urls.get(r.main_photo) : undefined }));
}

/** Adds signed links to a card's photos (someone's card, or your own preview). */
export async function signCard(card: ProfileCard): Promise<ProfileCard> {
  const urls = await signPhotos(card.photos.map((p) => p.key));
  return { ...card, photos: card.photos.map((p) => ({ ...p, url: urls.get(p.key) })) };
}

export const profileCard = (id: string) => call<ProfileCard>('profile_card', { p_profile: id }).then(signCard);

/** Returns the match id when they had already liked you back. */
export async function sendLike(to: string, target: LikeTarget, note: string, purpose?: string): Promise<string | null> {
  const rows = await call<{ like_id: string; match_id: string | null }[]>('send_like', {
    p_to_profile: to, p_kind: target.kind,
    p_item: target.kind === 'profile' ? null : target.id,
    p_item_version: target.kind === 'profile' ? null : target.version,
    p_note: note.trim() || null, p_purpose: purpose ?? null,
    p_idem: randomUUID(),   // the server keeps one like per key, so a retried send can't double up
  });
  return rows[0]?.match_id ?? null;
}

export const pass = (id: string) => call<void>('pass', { p_profile: id });
export const block = (id: string) => call<void>('block', { p_profile: id });
/** False when the fix is no longer inside the trip's terminal. */
export const reverify = (fix: Fix) => call<boolean>('reverify', { p_lat: fix.lat, p_lng: fix.lng, p_accuracy_m: fix.accuracy });
