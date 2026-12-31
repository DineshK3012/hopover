import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import { locate } from '@/lib/api';
import { clearDraft, setDraft } from '@/lib/checkin-draft';
import { BackHeader, Btn, C, Chip, ErrorText, font, Glass, Icon, Note, Rise, Screen, Small, Title } from '@/ui/kit';
import { Radar } from '@/ui/radar';

type Line = { text: string; state: 'done' | 'busy' };

// Kit board "Checkin-scan": radar while we find the terminal, then the "Add your flight" card.
// Boarding-pass scanning (HOP-043) waits on its spike, so the card offers manual entry or skip.
export default function CheckinScan() {
  const [lines, setLines] = useState<Line[]>([{ text: 'Finding your terminal…', state: 'busy' }]);
  const [problem, setProblem] = useState<null | 'denied' | 'outside' | string>(null);
  const [attempt, setAttempt] = useState(0);
  const [found, setFound] = useState(false);
  const [credit, setCredit] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void (async () => {
      clearDraft();
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (!alive) return;
      if (status !== 'granted') { setProblem('denied'); return; }
      try {
        const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
        // The fix goes to the server once for the terminal check and is never stored.
        const fix = { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: Math.round(pos.coords.accuracy ?? 999) };
        const where = await locate(fix);
        if (!alive) return;
        if (!where) { setLines([{ text: 'Location checked', state: 'done' }]); setProblem('outside'); return; }
        setDraft({ fix, where });
        setCredit(where.attribution);
        setLines([
          // The accuracy helps field tests judge GPS inside the building (spike HOP-002).
          { text: `Location found · ±${fix.accuracy} m`, state: 'done' },
          { text: `${where.terminal_name} · ${where.airport_iata}`, state: 'done' },
          { text: 'After security?', state: 'busy' },
        ]);
        setTimeout(() => alive && setFound(true), 700);
      } catch (e) { if (alive) setProblem((e as Error).message); }
    })();
    return () => { alive = false; };
  }, [attempt]);

  const retry = () => { setProblem(null); setFound(false); setCredit(null); setLines([{ text: 'Finding your terminal…', state: 'busy' }]); setAttempt((a) => a + 1); };
  const message = problem === 'denied' ? 'Location is off. Hopover needs it once, to check you’re inside the terminal. Turn it on in Settings.'
    : problem === 'outside' ? 'You’re not inside an airport terminal we know yet.' : problem;

  return (
    <Screen scroll={false}
      header={<BackHeader onBack={() => router.replace('/')} right={<Chip title={problem ? 'Not found' : found ? 'Found' : 'Locating'} live={!problem && !found} />} />}
      footer={problem ? <><Btn title="Try again" onPress={retry} /><Btn title="Back" kind="ghost" onPress={() => router.replace('/')} /></>
        : found ? (
          <Rise>
            <Glass strong rim r={26} style={{ padding: 16, gap: 10 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 2 }}>
                <Text style={{ fontFamily: font.semibold, fontSize: 17, color: '#fff' }}>Add your flight</Text>
                <Small>Step 2 of 3</Small>
              </View>
              <Btn title="Enter flight manually" icon="edit" onPress={() => router.push('/flight' as never)} />
              <Btn title="Skip for now" kind="glass" onPress={() => router.push('/zone' as never)} />
              <Note icon="lock">Your flight stays private. We only use it to know how long you’re here.</Note>
            </Glass>
          </Rise>
        ) : undefined}>
      <Rise d={1} style={{ marginTop: 24 }}><Title parts={['Check in to\nyour ', 'airport']} /></Rise>
      <Rise d={2}><Small style={{ marginTop: 8 }}>Hopover only works once we know you’re really here.</Small></Rise>
      <View style={{ flex: 1, minHeight: 0, alignItems: 'center', justifyContent: 'center', gap: 16 }}>
        <Rise d={2} style={{ alignItems: 'center', justifyContent: 'center' }}>
          <Radar size={236} dot={false} />
          <Glass rim r={28} style={{ position: 'absolute', width: 56, height: 56, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="plane" size={24} />
          </Glass>
        </Rise>
        <View style={{ gap: 10 }}>
          {lines.map((l, i) => (
            <Rise key={l.text} d={2 + i} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              {l.state === 'done' ? (
                <View style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}><Icon name="check" size={12} color="#000" strokeWidth={2.4} /></View>
              ) : <ActivityIndicator size="small" color="#fff" style={{ width: 18, height: 18 }} />}
              <Text style={{ fontFamily: i === 1 ? font.medium : font.regular, fontSize: 14, color: i === 0 ? C.text3 : i === 1 ? '#fff' : C.text2 }}>{l.text}</Text>
            </Rise>
          ))}
          {/* Terminal outlines from OpenStreetMap carry its credit (ODbL). */}
          {credit ? <Small style={{ fontSize: 12, color: C.text3, marginTop: 2 }}>Terminal outline {credit}</Small> : null}
        </View>
      </View>
      {found ? null : (
        <View style={{ paddingBottom: 8 }}>
          {message ? <ErrorText>{message}</ErrorText>
            : <Note icon="lock">Your exact position is checked once and never stored. Others only see your zone.</Note>}
        </View>
      )}
    </Screen>
  );
}
