// The deck, the profile view, likes, passes and blocks. Everything goes through `api.*` functions,
// which decide who you may see; photos are opened with short-lived signed links.
import { randomUUID } from 'expo-crypto';

import { explain, type Fix, type Intent } from './api';
import { supabase } from './supabase';

export type DeckCard = {
  profile_id: string; first_name: string; age: number | null; headline: string | null; verified: boolean;
  zone_code: string; overlap_min: number; free_label: string; score: number;
  main_photo: string | null; photo_count: number; role_title: string | null; industry: string | null;
  prompt_label: string | null; prompt_answer: string | null;
  /** Signed link for main_photo. */
  photo?: string;
};

export type ProfileCard = {
  profile_id: string; intent: Intent; first_name: string; age: number | null; headline: string | null; home_city: string | null;
  verified: boolean; zone_code: string; zone_label: string; side: 'landside' | 'airside'; free_label: string;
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
  intent_not_live: 'That mode isn’t on for this trip.',
  no_profile_for_intent: 'Set up that profile first.',
  not_available: 'They’re no longer around.',
  daily_like_cap: 'That’s a lot of likes for one day. Try again tomorrow.',
  location_inaccurate: 'Your location is too rough right now. Move near a window and try again.',
};

async function call<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(MESSAGES[error.message ?? ''] ?? explain(error));
  return data as T;
}

async function sign(keys: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (!keys.length) return out;
  const { data } = await supabase.storage.from('profile-photos').createSignedUrls(keys, 3600);
  data?.forEach((d, i) => { if (d.signedUrl) out.set(keys[i]!, d.signedUrl); });
  return out;
}

export async function discover(intent: Intent): Promise<DeckCard[]> {
  const rows = await call<DeckCard[]>('discover', { p_intent: intent });
  const urls = await sign(rows.flatMap((r) => (r.main_photo ? [r.main_photo] : [])));
  return rows.map((r) => ({ ...r, photo: r.main_photo ? urls.get(r.main_photo) : undefined }));
}

export async function profileCard(id: string): Promise<ProfileCard> {
  const card = await call<ProfileCard>('profile_card', { p_profile: id });
  const urls = await sign(card.photos.map((p) => p.key));
  return { ...card, photos: card.photos.map((p) => ({ ...p, url: urls.get(p.key) })) };
}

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
