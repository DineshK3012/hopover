import { Redirect, router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import { INTENT } from '@/lib/intents';
import { nextMeetup, type Meetup } from '@/lib/meetups';
import { openMeetup, openPerks } from '@/lib/routes';
import { useTrip } from '@/lib/use-trip';
import { ActionRow, BackHeader, Btn, C, Chip, ErrorText, font, Glass, Icon, Label, Mono, Rise, Scene, Screen, Small, Title } from '@/ui/kit';
import { hhmm, LeavingSoon, Ring } from '@/ui/trip-bits';

// Kit boards "Trip-pass", "Hide-me-active" (the hidden state) and "Leaving-soon" (the banner).
export default function TripPass() {
  const { trip, error, busy, leftMs, end, hide } = useTrip();
  if (trip === undefined) return <Scene><View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color="#fff" /></View></Scene>;
  if (!trip) return <Redirect href="/" />;

  const leftMin = Math.max(0, Math.ceil(leftMs / 60_000));
  const pct = Math.min(1, leftMin / 180);
  const until = new Date(trip.free_until);
  const where = trip.is_test ? ' · test airport' : '';

  return (
    <Screen
      header={<BackHeader onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        right={trip.hidden ? <Chip title={`Hidden${where}`} icon="eye-off" outline /> : <Chip title={`Live${where}`} live />} />}
      footer={<>
        <Btn title={trip.hidden ? 'Appear again' : 'Hide me now'} icon={trip.hidden ? 'eye' : 'eye-off'} kind="glass"
          onPress={() => hide(!trip.hidden)} busy={busy === 'hide'} />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Btn title="Change zone" kind="glass" onPress={() => router.push('/check-in' as never)} style={{ flex: 1 }} />
          <Btn title="End trip early" kind="danger" onPress={end} busy={busy === 'end'} style={{ flex: 1 }} />
        </View>
      </>}>
      <LeavingSoon leftMs={leftMs} until={until} />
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
                <Text style={{ fontFamily: font.semibold, fontSize: 17, color: '#fff' }}>You’re hidden</Text>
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
      <NextMeetup />
      <Rise d={2}>
        <Glass r={20} style={{ marginTop: 14 }}>
          <ActionRow icon="tag" title="Perks nearby" sub="Offers from places on your side of security" onPress={openPerks} style={{ paddingHorizontal: 14 }} />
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

// Your next confirmed meetup on this trip, one tap from the pass.
function NextMeetup() {
  const [m, setM] = useState<Meetup | null>(null);
  useFocusEffect(useCallback(() => { nextMeetup().then(setM).catch(() => undefined); }, []));
  if (!m) return null;
  return (
    <Rise d={2}>
      <Glass r={20} style={{ marginTop: 14 }}>
        <Btn title={`Meetup with ${m.other.first_name} · ${m.venue.name} · ${hhmm(new Date(m.starts_at))}`} icon="coffee" kind="ghost"
          onPress={() => openMeetup(m.meetup_id)} />
      </Glass>
    </Rise>
  );
}
