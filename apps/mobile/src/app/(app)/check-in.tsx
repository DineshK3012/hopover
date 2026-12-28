import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { checkIn, locate, type Fix, type Intent, type Located } from '@/lib/api';
import { Body, Button, Chip, ErrorText, H1, Label, Screen } from '@/ui/hop';

const FREE_MINUTES = [30, 60, 90, 120, 180];
const PAX = { domestic: 'Domestic', international: 'International' } as const;

type State =
  | { step: 'finding' }
  | { step: 'denied' }
  | { step: 'outside' }
  | { step: 'error'; message: string }
  | { step: 'found'; fix: Fix; where: Located };

export default function CheckIn() {
  const [state, setState] = useState<State>({ step: 'finding' });
  const [zoneId, setZoneId] = useState<string | null>(null);
  const [minutes, setMinutes] = useState(60);
  const [intents, setIntents] = useState<Intent[]>(['dating']);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Runs the location check. It sets no state before its first await, so it can start from an effect.
  async function run() {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') return setState({ step: 'denied' });
    try {
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      // The fix is sent once to the server for the terminal check and then dropped; it is never stored.
      const fix = { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: Math.round(pos.coords.accuracy ?? 999) };
      const where = await locate(fix);
      if (!where) return setState({ step: 'outside' });
      setState({ step: 'found', fix, where });
      if (where.zones.length === 1) setZoneId(where.zones[0]!.id);
    } catch (e) {
      setState({ step: 'error', message: (e as Error).message });
    }
  }
  useEffect(() => { void Promise.resolve().then(run); }, []);
  function retry() {
    setState({ step: 'finding' });
    setError(null);
    run();
  }

  function toggle(i: Intent) {
    setIntents((cur) => (cur.includes(i) ? cur.filter((x) => x !== i) : [...cur, i]));
  }

  async function confirm() {
    if (state.step !== 'found' || !zoneId) return;
    setBusy(true);
    setError(null);
    try {
      await checkIn(state.fix, zoneId, new Date(Date.now() + minutes * 60_000), intents);
      router.back();
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  }

  if (state.step !== 'found') {
    const text = {
      finding: ['Finding your terminal…', 'This takes a few seconds.'],
      denied: ['Location is off', 'Hopover needs your location once, to check you are inside the terminal. Turn it on in Settings.'],
      outside: ["You’re not in a terminal", "We couldn’t match your location to an airport terminal we know yet."],
      error: ["Couldn’t check your location", state.step === 'error' ? state.message : ''],
    }[state.step];
    return (
      <Screen footer={<>
        {state.step !== 'finding' ? <Button title="Try again" onPress={retry} /> : null}
        <Button title="Back" kind="ghost" onPress={() => router.back()} />
      </>}>
        <H1>{text[0]}</H1>
        <Body>{text[1]}</Body>
      </Screen>
    );
  }

  const { where } = state;
  return (
    <Screen footer={<>
      <Button title="Check in" onPress={confirm} busy={busy} disabled={!zoneId || intents.length === 0} />
      <Button title="Back" kind="ghost" onPress={() => router.back()} />
    </>}>
      <ScrollView contentContainerStyle={{ gap: 14, paddingBottom: 12 }} showsVerticalScrollIndicator={false}>
        <H1>{where.airport_iata} · {where.terminal_name}</H1>
        <Body>{where.is_test ? 'Test airport. ' : ''}Which area are you in? Check the signs near you.</Body>

        <Label>Your area</Label>
        <View style={{ gap: 8 }}>
          {where.zones.map((z) => (
            <Chip key={z.id} title={`Zone ${z.code} · ${z.label}`} sub={`${z.side === 'airside' ? 'After security' : 'Before security'} · ${PAX[z.pax_area]}`}
              on={zoneId === z.id} onPress={() => setZoneId(z.id)} />
          ))}
        </View>

        <Label>How long are you free?</Label>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {FREE_MINUTES.map((m) => (
            <Chip key={m} title={m < 60 ? `${m} min` : `${m / 60} h`} on={minutes === m} onPress={() => setMinutes(m)} />
          ))}
        </View>

        <Label>Here for</Label>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Chip title="Dating" on={intents.includes('dating')} onPress={() => toggle('dating')} />
          <Chip title="Networking" on={intents.includes('networking')} onPress={() => toggle('networking')} />
        </View>
        {error ? <ErrorText>{error}</ErrorText> : null}
      </ScrollView>
    </Screen>
  );
}
