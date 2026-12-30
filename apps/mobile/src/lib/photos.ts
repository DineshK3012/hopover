// Signed links to private profile photos. The storage policy decides who may sign which photo; links
// last an hour, so they're reused until shortly before they expire (this also keeps expo-image's cache).
import { supabase } from './supabase';

const LIFETIME_S = 3600;
const cache = new Map<string, { url: string; until: number }>();
supabase.auth.onAuthStateChange((event) => { if (event === 'SIGNED_OUT') cache.clear(); });

export async function signPhotos(keys: string[]): Promise<Map<string, string>> {
  const now = Date.now();
  const out = new Map<string, string>();
  const need: string[] = [];
  for (const k of new Set(keys)) {
    const hit = cache.get(k);
    if (hit && hit.until > now + 5 * 60_000) out.set(k, hit.url); else need.push(k);
  }
  if (need.length) {
    const { data } = await supabase.storage.from('profile-photos').createSignedUrls(need, LIFETIME_S);
    data?.forEach((d, i) => {
      if (!d.signedUrl) return;
      cache.set(need[i]!, { url: d.signedUrl, until: now + LIFETIME_S * 1000 });
      out.set(need[i]!, d.signedUrl);
    });
  }
  return out;
}

/** Adds `photoUrl` to each row that has a `photo` key. */
export async function withPhotoUrls<T extends { photo: string | null }>(rows: T[]): Promise<(T & { photoUrl?: string })[]> {
  const urls = await signPhotos(rows.flatMap((r) => (r.photo ? [r.photo] : [])));
  return rows.map((r) => ({ ...r, photoUrl: r.photo ? urls.get(r.photo) : undefined }));
}
