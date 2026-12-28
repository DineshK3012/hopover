import { supabase } from './supabase';

export type Intent = 'dating' | 'networking';
export type Zone = { id: string; code: string; label: string; side: 'landside' | 'airside'; pax_area: 'domestic' | 'international'; pier: string | null };
export type Located = { terminal_id: string; airport_iata: string; airport_name: string; terminal_code: string; terminal_name: string; is_test: boolean; zones: Zone[] };
export type MySession = { airport_iata: string; terminal_code: string; terminal_name: string; zone_code: string; zone_label: string; free_until: string; live_intents: Intent[]; is_test: boolean };
export type Fix = { lat: number; lng: number; accuracy: number };

/** Plain-language text for the error codes the api functions raise. */
const MESSAGES: Record<string, string> = {
  location_inaccurate: 'Your location is too rough right now. Move near a window and try again.',
  outside_airport: "You’re not inside an airport terminal we know yet.",
  zone_not_in_terminal: "That area isn’t part of this terminal today. Pick another.",
  bad_free_window: 'Free time must end between 10 minutes and 6 hours from now.',
  no_intent: 'Choose Dating, Networking or both.',
  account_not_active: 'Finish setting up your profile first.',
  not_authenticated: 'Please sign in again.',
};
export function explain(error: { message?: string } | null | undefined): string {
  if (!error?.message) return 'Something went wrong. Try again.';
  return MESSAGES[error.message] ?? 'Something went wrong. Try again.';
}

export async function locate(fix: Fix): Promise<Located | null> {
  const { data, error } = await supabase.rpc('locate', { p_lat: fix.lat, p_lng: fix.lng, p_accuracy_m: fix.accuracy });
  if (error) throw new Error(explain(error));
  return (data as Located[])[0] ?? null;
}

export async function checkIn(fix: Fix, zoneId: string, freeUntil: Date, intents: Intent[]): Promise<void> {
  const { error } = await supabase.rpc('check_in', {
    p_lat: fix.lat, p_lng: fix.lng, p_accuracy_m: fix.accuracy,
    p_zone_id: zoneId, p_free_until: freeUntil.toISOString(), p_intents: intents,
  });
  if (error) throw new Error(explain(error));
}

export async function mySession(): Promise<MySession | null> {
  const { data, error } = await supabase.rpc('my_session');
  if (error) throw new Error(explain(error));
  return (data as MySession[])[0] ?? null;
}

export async function endSession(): Promise<void> {
  const { error } = await supabase.rpc('end_session');
  if (error) throw new Error(explain(error));
}
