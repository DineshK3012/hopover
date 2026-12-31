import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import { endSession, mySession, setHidden, type MySession } from './api';
import { setLastTrip } from './checkin-draft';
import { useOnForeground } from './use-foreground';

/**
 * The live trip for the deck and the trip pass: loads it, ticks the clock (every second in the last
 * minutes, for the leaving-soon countdown), moves to "Trip ended" when time is up, and hides or ends it.
 */
export function useTrip() {
  const [trip, setTrip] = useState<MySession | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<null | 'end' | 'hide'>(null);
  const [now, setNow] = useState(() => Date.now());
  const leftMs = trip ? new Date(trip.free_until).getTime() - now : Infinity;
  const fast = leftMs <= 11 * 60_000;

  const reload = useCallback(() => { mySession().then(setTrip).catch((e: Error) => setError(e.message)); }, []);
  // First show (focus doesn't fire when the guard swaps stacks) and every return, e.g. after checking in.
  useEffect(reload, [reload]);
  useFocusEffect(reload);
  // The trip can change elsewhere (extended on the trip pass, ended by the server), so read it again
  // when the app comes back to the front and every few minutes while a trip is on.
  useOnForeground(reload, 5 * 60_000, !!trip);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), fast ? 1000 : 30_000); return () => clearInterval(t); }, [fast]);
  // Time's up: the server job expires the trip within a minute; the app moves on at once.
  useEffect(() => {
    if (trip && leftMs <= 0) { setLastTrip(trip); router.replace('/trip-ended' as never); }
  }, [trip, leftMs]);

  async function end() {
    if (!trip) return;
    setBusy('end');
    try { await endSession(); setLastTrip(trip); router.replace('/trip-ended' as never); } catch (e) { setError((e as Error).message); }
    setBusy(null);
  }

  async function hide(hidden: boolean) {
    setBusy('hide'); setError(null);
    try { await setHidden(hidden); setTrip(await mySession()); } catch (e) { setError((e as Error).message); }
    setBusy(null);
  }

  return { trip, error, busy, now, leftMs, reload, end, hide };
}
