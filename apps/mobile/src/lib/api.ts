import { supabase } from './supabase';

export type Intent = 'dating' | 'networking';
export type Zone = { id: string; code: string; label: string; side: 'landside' | 'airside'; pax_area: 'domestic' | 'international'; pier: string | null };
export type Located = {
  terminal_id: string; airport_iata: string; airport_name: string; terminal_code: string; terminal_name: string; is_test: boolean; zones: Zone[];
  /** The outline's credit when it isn't our own data ("© OpenStreetMap contributors"). */
  attribution: string | null;
};
export type MySession = {
  airport_iata: string; terminal_code: string; terminal_name: string; zone_code: string; zone_label: string;
  free_until: string; live_intents: Intent[]; is_test: boolean;
  hidden: boolean; hidden_at: string | null; started_at: string;
  /** Your own flight ("6E 2417") and estimated boarding; never shown to anyone else. */
  flight: string | null; boarding_at: string | null;
  /** Last location check; the deck needs one from the last 20 minutes. */
  verified_at: string;
};
export type Flight = { airline: string; number: string; date: string; departsAt: Date };
export type Fix = { lat: number; lng: number; accuracy: number };

/** Plain-language text for the error codes the api functions raise. */
const MESSAGES: Record<string, string> = {
  no_live_session: 'Your trip has ended. Check in again to carry on.',
  on_hold: 'Your account is paused while our safety team takes a look. We’ll let you know.',
  bad_airline: 'Pick your airline.',
  bad_flight_number: 'Flight numbers are up to four digits, like 2417.',
  bad_flight_date: 'Pick a date from today to 30 days ahead.',
  bad_departure: 'Check the departure time. It should be later today or within 30 days.',
  location_inaccurate: 'Your location is too rough right now. Move near a window and try again.',
  outside_airport: "You’re not inside an airport terminal we know yet.",
  zone_not_in_terminal: "That area isn’t part of this terminal today. Pick another.",
  bad_free_window: 'Free time must end between 10 minutes and 6 hours from now.',
  no_intent: 'Choose Dating, Networking or both.',
  profile_incomplete: 'Finish that profile first: photos, and prompts for Dating or your role for Networking.',
  account_not_active: 'Finish setting up your profile first.',
  not_authenticated: 'Please sign in again.',
};
export function explain(error: { message?: string } | null | undefined): string {
  if (!error?.message) return 'Something went wrong. Try again.';
  return MESSAGES[error.message] ?? 'Something went wrong. Try again.';
}

/**
 * An error from an api function. `code` is what the function raised (e.g. 'chat_closed'); `server` is
 * false when the request never got an answer (offline), which is the only case worth retrying.
 */
export class ApiError extends Error {
  constructor(public code: string, message: string, public server: boolean) { super(message); }
}

/** Calls an api function. A module passes its own copy for its codes; everything else falls back to `explain`. */
export async function rpc<T>(fn: string, args?: Record<string, unknown>, messages: Record<string, string> = {}): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) {
    const code = error.message ?? '';
    throw new ApiError(code, messages[code] ?? explain(error), !!error.code);   // PostgREST sets a code only when the database answered
  }
  return data as T;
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

/** Saves your flight to private travel data; returns the estimated boarding time. */
export async function saveFlight(f: Flight): Promise<Date> {
  const { data, error } = await supabase.rpc('save_flight', {
    p_airline: f.airline, p_number: f.number, p_date: f.date, p_departs_at: f.departsAt.toISOString(),
  });
  if (error) throw new Error(explain(error));
  return new Date(data as string);
}

export async function setHidden(hidden: boolean): Promise<void> {
  const { error } = await supabase.rpc('set_hidden', { p_hidden: hidden });
  if (error) throw new Error(explain(error));
}

/** Which modes this trip is live in (the mode switch). Returns the modes now live. */
export const setLiveIntents = (intents: Intent[]) => rpc<Intent[]>('set_live_intents', { p_intents: intents });

/** "Got it" on the three-monthly house rules reminder. */
export const ackRulesReminder = () => rpc<void>('ack_rules_reminder');

/** Boarding is estimated at 30 minutes before departure until a schedule look-up exists (HOP-007). */
export const boardingFor = (departsAt: Date) => new Date(departsAt.getTime() - 30 * 60_000);
