import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { endSession, mySession, setHidden, type MySession } from '@/lib/api';
import { setLastTrip } from '@/lib/checkin-draft';
import { useMe } from '@/lib/me';
import { supabase } from '@/lib/supabase';
import { Body, Btn, C, Chip, ErrorText, font, Glass, Icon, IconBtn, Label, Mono, Rise, Scene, Screen, Small, Title } from '@/ui/kit';

const INTENT = { dating: { title: 'Dating', icon: 'like' }, networking: { title: 'Networking', icon: 'briefcase' } } as const;

export default function Home() {
  const { me } = useMe();
  const [trip, setTrip] = useState<MySession | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<null | 'end' | 'hide'>(null);
  const [now, setNow] = useState(() => Date.now());
  const leftMs = trip ? new Date(trip.free_until).getTime() - now : Infinity;
  const fast = leftMs <= 11 * 60_000;   // tick every second in the last minutes, for the leaving-soon countdown

  const load = useCallback(() => { mySession().then(setTrip).catch((e: Error) => setError(e.message)); }, []);
  // First show (focus doesn't fire when the guard swaps stacks) and every return, e.g. after checking in.
  useEffect(load, [load]);
  useFocusEffect(load);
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

  if (trip === undefined) return <Scene><View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color="#fff" /></View></Scene>;

  if (!trip) {
    return (
      <Screen header={<>
          <View style={{ width: 40 }} />
          <Text style={{ flex: 1, textAlign: 'center', fontFamily: font.semibold, fontSize: 16, color: '#fff', letterSpacing: -0.3 }}>hopover</Text>
          <IconBtn name="more" label="Sign out" plain onPress={() => supabase.auth.signOut()} />
        </>}
        footer={<Btn title="Check in at the airport" onPress={() => router.push('/check-in' as never)} />}>
        <Rise style={{ marginTop: 40 }}><Title parts={['Hi ', { silver: (me && me.has_account && me.first_name) || 'there' }]} /></Rise>
        <Rise d={1}><Body style={{ marginTop: 10 }}>When you’re inside the terminal, check in to see who else is there.</Body></Rise>
        {error ? <View style={{ marginTop: 16 }}><ErrorText>{error}</ErrorText></View> : null}
      </Screen>
    );
  }

  const leftMin = Math.max(0, Math.ceil(leftMs / 60_000));
  const pct = Math.min(1, leftMin / 180);
  const until = new Date(trip.free_until);
  const soon = leftMs <= 10 * 60_000;
  const where = trip.is_test ? ' · test airport' : '';

  // Kit boards "Trip-pass", "Hide-me-active" (the hidden state) and "Leaving-soon" (the banner).
  return (
    <Screen
      header={<><View style={{ width: 40 }} /><View style={{ flex: 1 }} />
        {trip.hidden ? <Chip title={`Hidden${where}`} icon="eye-off" outline /> : <Chip title={`Live${where}`} live />}</>}
      footer={<>
        <Btn title={trip.hidden ? 'Appear again' : 'Hide me now'} icon={trip.hidden ? 'eye' : 'eye-off'} kind="glass"
          onPress={() => hide(!trip.hidden)} busy={busy === 'hide'} />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Btn title="Change zone" kind="glass" onPress={() => router.push('/check-in' as never)} style={{ flex: 1 }} />
          <Btn title="End trip early" kind="danger" onPress={end} busy={busy === 'end'} style={{ flex: 1 }} />
        </View>
      </>}>
      {soon ? (
        <Rise>
          <Glass strong rim r={22} style={{ marginTop: 10, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <Ring size={52} pct={leftMs / (10 * 60_000)} stroke={3}>
              <Mono style={{ fontSize: 13 }}>{mmss(leftMs)}</Mono>
            </Ring>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: font.semibold, fontSize: 15, color: '#fff' }}>Leaving soon: {leftMin} min left</Text>
              <Small style={{ marginTop: 2 }}>No one new will see you after {hhmm(until)}.</Small>
            </View>
          </Glass>
        </Rise>
      ) : null}
      <Rise style={{ marginTop: 14 }}><Title parts="Trip pass" /></Rise>
      <Rise d={1}>
        <Glass strong rim r={30} style={{ marginTop: 16, paddingVertical: 20, paddingHorizontal: 18, gap: 18 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Mono style={{ fontFamily: font.monoMedium, fontSize: 30, letterSpacing: -0.6 }}>{trip.airport_iata} · {trip.terminal_code}</Mono>
              <Small style={{ marginTop: 6 }}>{trip.terminal_name}</Small>
            </View>
            <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="plane" size={20} color="#000" />
            </View>
          </View>
          <View style={{ marginHorizontal: -18, justifyContent: 'center' }}>
            <View style={{ height: 1, borderTopWidth: 1, borderStyle: 'dashed', borderColor: C.line3, marginHorizontal: 14 }} />
            {/* Ticket notches, cut in the page colour. */}
            <View style={{ position: 'absolute', left: -12, width: 24, height: 24, borderRadius: 12, backgroundColor: C.bg, borderWidth: 1, borderColor: C.line2 }} />
            <View style={{ position: 'absolute', right: -12, width: 24, height: 24, borderRadius: 12, backgroundColor: C.bg, borderWidth: 1, borderColor: C.line2 }} />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 20 }}>
            <Ring size={120} pct={pct} stroke={4}>
              <Mono style={{ fontFamily: font.monoMedium, fontSize: 24 }}>{Math.floor(leftMin / 60)}:{String(leftMin % 60).padStart(2, '0')}</Mono>
              <Label style={{ marginTop: 2 }}>left</Label>
            </Ring>
            <View style={{ minWidth: 0 }}>
              <Label>Live since</Label>
              <Mono style={{ marginTop: 4, fontSize: 18 }}>{hhmm(new Date(trip.started_at))}</Mono>
              <Label style={{ marginTop: 12 }}>Free until</Label>
              <Mono style={{ marginTop: 4, fontSize: 18 }}>~{hhmm(until)}</Mono>
            </View>
          </View>
          <View>
            <Fact k="Zone" v={<Text style={{ fontFamily: font.medium, fontSize: 15, color: '#fff' }}>Zone {trip.zone_code} · {trip.zone_label}</Text>} />
            {trip.flight ? <Fact k="Flight · only you" v={<Mono style={{ fontSize: 15 }}>{trip.flight}{trip.boarding_at ? ` · boards ${hhmm(new Date(trip.boarding_at))}` : ''}</Mono>} /> : null}
            <Fact k="Modes live" v={<View style={{ flexDirection: 'row', gap: 6 }}>{trip.live_intents.map((i) => <Chip key={i} title={INTENT[i].title} icon={INTENT[i].icon} on />)}</View>} />
          </View>
          {trip.hidden ? (
            <Glass r={16} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, paddingHorizontal: 16 }}>
              <Icon name="eye-off" size={20} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: font.semibold, fontSize: 17, color: '#fff' }}>You’re <Text style={{ fontFamily: font.serifItalic, fontSize: 19, color: C.text2 }}>hidden</Text></Text>
                <Small style={{ marginTop: 2 }}>No one new can see you.{trip.hidden_at ? ` Hidden since ${hhmm(new Date(trip.hidden_at))}.` : ''}</Small>
              </View>
            </Glass>
          ) : (
            <Glass r={16} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, paddingHorizontal: 16 }}>
              <Icon name="eye" size={18} />
              <Small style={{ flex: 1, color: '#fff' }}>Visible to travellers in Zone {trip.zone_code}</Small>
            </Glass>
          )}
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

function Ring({ size, pct, stroke, children }: { size: number; pct: number; stroke: number; children: React.ReactNode }) {
  const r = size / 2 - stroke;
  const c = 2 * Math.PI * r;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(255,255,255,0.12)" strokeWidth={stroke} fill="none" />
        <Circle cx={size / 2} cy={size / 2} r={r} stroke="#fff" strokeWidth={stroke} fill="none" strokeLinecap="round"
          strokeDasharray={`${c}`} strokeDashoffset={c * (1 - Math.max(0, Math.min(1, pct)))} />
      </Svg>
      {children}
    </View>
  );
}

const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const mmss = (ms: number) => {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
};
