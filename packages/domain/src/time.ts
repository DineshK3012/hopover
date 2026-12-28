// Pure time rules shared by the app and the server. They must match supabase/migrations/*_api.sql.
const MIN = 60_000;

/** Minutes two people are both free from `now`, never negative. */
export function overlapMinutes(aFreeUntil: Date, bFreeUntil: Date, now: Date): number {
  const end = Math.min(aFreeUntil.getTime(), bFreeUntil.getTime());
  return Math.max(0, Math.floor((end - now.getTime()) / MIN));
}

/**
 * The rounded label others see instead of an exact time (FR-03.4).
 * Same rule as api.discover: under 20 min "leaving soon", under 50 min in 15-minute steps,
 * otherwise half hours ("~1 h", "~1.5 h").
 */
export function freeLabel(freeUntil: Date, now: Date): string {
  const mins = (freeUntil.getTime() - now.getTime()) / MIN;
  if (mins < 20) return 'leaving soon';
  if (mins < 50) return `~${Math.round(mins / 15) * 15} min`;
  const halfHours = Math.round((mins / 60) * 2) / 2;
  return `~${Number.isInteger(halfHours) ? halfHours : halfHours.toFixed(1)} h`;
}

/** A free window must end at least 10 minutes from now and at most 6 hours away (api.start_session). */
export function isValidFreeUntil(freeUntil: Date, now: Date): boolean {
  const mins = (freeUntil.getTime() - now.getTime()) / MIN;
  return mins > 10 && mins <= 6 * 60;
}

/** A meetup must end at least 10 minutes before the earlier boarding time of the two (FR-07.2). */
export function meetupFits(meetupEnd: Date, boardingA: Date, boardingB: Date): boolean {
  const earlier = Math.min(boardingA.getTime(), boardingB.getTime());
  return meetupEnd.getTime() <= earlier - 10 * MIN;
}
