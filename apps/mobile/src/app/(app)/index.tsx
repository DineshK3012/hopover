import { freeLabel } from '@hopover/domain';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { endSession, mySession, type MySession } from '@/lib/api';
import { useMe } from '@/lib/me';
import { supabase } from '@/lib/supabase';
import { Body, Btn, C, Chip, ErrorText, font, Glass, Icon, IconBtn, Label, Mono, Rise, Scene, Screen, Small, Title } from '@/ui/kit';

const INTENT = { dating: { title: 'Dating', icon: 'like' }, networking: { title: 'Networking', icon: 'briefcase' } } as const;

export default function Home() {
  const { me } = useMe();
  const [trip, setTrip] = useState<MySession | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(() => { mySession().then(setTrip).catch((e: Error) => setError(e.message)); }, []);
  // First show (focus doesn't fire when the guard swaps stacks) and every return, e.g. after checking in.
  useEffect(load, [load]);
  useFocusEffect(load);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(t); }, []);

  async function end() {
    setBusy(true);
    try { await endSession(); setTrip(null); } catch (e) { setError((e as Error).message); }
    setBusy(false);
  }

  if (trip === undefined) return <Scene><View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color="#fff" /></View></Scene>;

  if (!trip) {
    return (
      <Screen header={<>
          <View style={{ width: 40 }} />
          <Text style={{ flex: 1, textAlign: 'center', fontFamily: font.semibold, fontSize: 16, color: '#fff', letterSpacing: -0.3 }}>hopover</Text>
          <IconBtn name="more" label="Sign out" plain onPress={() => supabase.auth.signOut()} />
        </>}
        footer={<Btn title="Check in at the airport" onPress={() => router.push('/check-in' as never)} />}>
        <Rise style={{ marginTop: 40 }}><Title parts={['Hi ', { silver: me && me.has_account ? me.first_name : 'there' }]} /></Rise>
        <Rise d={1}><Body style={{ marginTop: 10 }}>When you’re inside the terminal, check in to see who else is there.</Body></Rise>
        {error ? <View style={{ marginTop: 16 }}><ErrorText>{error}</ErrorText></View> : null}
      </Screen>
    );
  }

  const leftMin = Math.max(0, Math.round((new Date(trip.free_until).getTime() - now) / 60_000));
  const pct = Math.min(1, leftMin / 180);
  const until = new Date(trip.free_until);
  const hhmm = `${String(until.getHours()).padStart(2, '0')}:${String(Math.floor(until.getMinutes() / 5) * 5).padStart(2, '0')}`;

  // Kit board "Trip-pass".
  return (
    <Screen
      header={<><View style={{ width: 40 }} /><View style={{ flex: 1 }} /><Chip title={trip.is_test ? 'Live · test airport' : 'Live'} live /></>}
      footer={<View style={{ flexDirection: 'row', gap: 10 }}>
        <Btn title="Change zone" kind="glass" onPress={() => router.push('/check-in' as never)} style={{ flex: 1 }} />
        <Btn title="End trip early" kind="danger" onPress={end} busy={busy} style={{ flex: 1 }} />
      </View>}>
      <Rise style={{ marginTop: 14 }}><Title parts="Trip pass" /></Rise>
      <Rise d={1}>
        <Glass strong rim r={30} style={{ marginTop: 16, paddingVertical: 20, paddingHorizontal: 18, gap: 18 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Mono style={{ fontFamily: font.monoMedium, fontSize: 30, letterSpacing: -0.6 }}>{trip.airport_iata} · {trip.terminal_code}</Mono>
              <Small style={{ marginTop: 6 }}>{trip.terminal_name}</Small>
            </View>
            <IconBtn name="plane" label="Flight" solid />
          </View>
          <View style={{ marginHorizontal: -18, justifyContent: 'center' }}>
            <View style={{ height: 1, borderTopWidth: 1, borderStyle: 'dashed', borderColor: C.line3, marginHorizontal: 14 }} />
            {/* Ticket notches, cut in the page colour. */}
            <View style={{ position: 'absolute', left: -12, width: 24, height: 24, borderRadius: 12, backgroundColor: C.bg, borderWidth: 1, borderColor: C.line2 }} />
            <View style={{ position: 'absolute', right: -12, width: 24, height: 24, borderRadius: 12, backgroundColor: C.bg, borderWidth: 1, borderColor: C.line2 }} />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 20 }}>
            <View style={{ width: 120, height: 120, alignItems: 'center', justifyContent: 'center' }}>
              <Svg width={120} height={120} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
                <Circle cx={60} cy={60} r={56} stroke="rgba(255,255,255,0.12)" strokeWidth={4} fill="none" />
                <Circle cx={60} cy={60} r={56} stroke="#fff" strokeWidth={4} fill="none" strokeLinecap="round" strokeDasharray={`${2 * Math.PI * 56}`} strokeDashoffset={2 * Math.PI * 56 * (1 - pct)} />
              </Svg>
              <Mono style={{ fontFamily: font.monoMedium, fontSize: 24 }}>{Math.floor(leftMin / 60)}:{String(leftMin % 60).padStart(2, '0')}</Mono>
              <Label style={{ marginTop: 2 }}>left</Label>
            </View>
            <View style={{ minWidth: 0 }}>
              <Label>Others see</Label>
              <Mono style={{ marginTop: 4, fontSize: 18 }}>{freeLabel(until, new Date(now))}</Mono>
              <Label style={{ marginTop: 12 }}>Free until</Label>
              <Mono style={{ marginTop: 4, fontSize: 18 }}>~{hhmm}</Mono>
            </View>
          </View>
          <View>
            <Fact k="Zone" v={<Text style={{ fontFamily: font.medium, fontSize: 15, color: '#fff' }}>Zone {trip.zone_code} · {trip.zone_label}</Text>} />
            <Fact k="Modes live" v={<View style={{ flexDirection: 'row', gap: 6 }}>{trip.live_intents.map((i) => <Chip key={i} title={INTENT[i].title} icon={INTENT[i].icon} on />)}</View>} />
          </View>
          <Glass r={16} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, paddingHorizontal: 16 }}>
            <Icon name="eye" size={18} />
            <Small style={{ flex: 1, color: '#fff' }}>Visible to travellers in Zone {trip.zone_code}</Small>
          </Glass>
        </Glass>
      </Rise>
      <Rise d={3}><Label style={{ textAlign: 'center', marginTop: 16, fontFamily: font.regular }}>Others see your zone and a time range. Never your gate, seat or flight.</Label></Rise>
      {error ? <View style={{ marginTop: 16 }}><ErrorText>{error}</ErrorText></View> : null}
    </Screen>
  );
}

function Fact({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, minHeight: 40, borderTopWidth: 1, borderTopColor: C.line1 }}>
      <Text style={{ fontFamily: font.regular, fontSize: 15, color: C.text3 }}>{k}</Text>{v}
    </View>
  );
}
