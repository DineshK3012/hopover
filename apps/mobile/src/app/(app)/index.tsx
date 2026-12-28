import { freeLabel } from '@hopover/domain';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { endSession, mySession, type MySession } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { Body, Button, C, Card, ErrorText, H1, Label, Screen } from '@/ui/hop';

const INTENT = { dating: 'Dating', networking: 'Networking' } as const;

export default function Trip() {
  const [trip, setTrip] = useState<MySession | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    mySession().then(setTrip).catch((e: Error) => setError(e.message));
  }, []);
  // Load on first show (focus doesn't fire when the auth guard swaps stacks after sign-in),
  // and again whenever the screen comes back into focus, e.g. after checking in.
  useEffect(load, [load]);
  useFocusEffect(load);

  async function end() {
    setBusy(true);
    try { await endSession(); setTrip(null); } catch (e) { setError((e as Error).message); }
    setBusy(false);
  }

  if (trip === undefined) return <Screen><Body>Loading…</Body></Screen>;

  if (!trip) {
    return (
      <Screen footer={<>
        <Button title="Check in at the airport" onPress={() => router.push('/check-in')} />
        <Button title="Sign out" kind="ghost" onPress={() => supabase.auth.signOut()} />
      </>}>
        <H1>Not at an airport yet</H1>
        <Body>When you’re inside a terminal, check in to see who else is there.</Body>
        {error ? <ErrorText>{error}</ErrorText> : null}
      </Screen>
    );
  }

  return (
    <Screen footer={<>
      <Button title="End trip" kind="glass" onPress={end} busy={busy} />
      <Button title="Sign out" kind="ghost" onPress={() => supabase.auth.signOut()} />
    </>}>
      <H1>You’re checked in</H1>
      <Card>
        <Label>{trip.is_test ? 'Test airport' : 'Airport'}</Label>
        <Text style={{ color: C.text, fontSize: 22, fontWeight: '600' }}>{trip.airport_iata} · {trip.terminal_name}</Text>
        <Body>Zone {trip.zone_code} · {trip.zone_label}</Body>
        <View style={{ flexDirection: 'row', gap: 16, marginTop: 6 }}>
          <Body>Free {freeLabel(new Date(trip.free_until), new Date())}</Body>
          <Body>{trip.live_intents.map((i) => INTENT[i]).join(' + ')}</Body>
        </View>
      </Card>
      <Body style={{ color: C.text3, fontSize: 14 }}>Others only see your zone and roughly how long you’re free, never your exact time or location.</Body>
      {error ? <ErrorText>{error}</ErrorText> : null}
    </Screen>
  );
}
