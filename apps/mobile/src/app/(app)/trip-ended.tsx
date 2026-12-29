import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';

import { getLastTrip, setLastTrip } from '@/lib/checkin-draft';
import { Body, Btn, C, Label, Mono, Rise, Screen, Title } from '@/ui/kit';

// Kit board "Trip-ended": the flight arc and a thank-you. The kit's counts of matches, meetups and
// chats come with those features.
export default function TripEnded() {
  const [trip] = useState(getLastTrip);
  const [w, setW] = useState(0);
  const h = 220;
  const done = (to: '/' | '/check-in') => { setLastTrip(null); router.replace(to as never); };

  return (
    <Screen scroll={false}
      footer={<>
        <Btn title="Check in again" onPress={() => done('/check-in')} />
        <Btn title="Done" kind="ghost" onPress={() => done('/')} />
      </>}>
      <View style={{ flex: 1, justifyContent: 'flex-end' }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
        {w ? (
          <Rise>
            <Svg width={w} height={h}>
              <Defs>
                <LinearGradient id="arc" x1="0" y1="0" x2="1" y2="0">
                  <Stop offset="0" stopColor="#fff" stopOpacity={0.25} />
                  <Stop offset="0.5" stopColor="#fff" stopOpacity={0.9} />
                  <Stop offset="1" stopColor="#fff" stopOpacity={0.25} />
                </LinearGradient>
              </Defs>
              <Path d={`M6 ${h - 8} Q ${w / 2} ${-h * 0.75} ${w - 6} ${h - 8}`} stroke="url(#arc)" strokeWidth={1.5} strokeDasharray="60 10" fill="none" />
              <Circle cx={6} cy={h - 8} r={4} fill="#fff" />
              <Circle cx={w - 6} cy={h - 8} r={6} fill="rgba(255,255,255,0.18)" />
              <Circle cx={w - 6} cy={h - 8} r={3.5} fill="#fff" />
            </Svg>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 }}>
              <Mono style={{ fontSize: 12, color: C.text3 }}>{trip ? `${trip.airport_iata} · ${trip.terminal_code}` : 'Airport'}</Mono>
              <Mono style={{ fontSize: 12, color: C.text3 }}>{trip?.flight ?? 'Next stop'}</Mono>
            </View>
          </Rise>
        ) : null}
        <Rise d={1} style={{ marginTop: 28 }}><Title parts={[{ silver: 'Trip ended' }]} size="display" /></Rise>
        <Rise d={2}>
          <Body style={{ marginTop: 8 }}>{trip ? `${trip.terminal_name} · thanks for travelling kindly.` : 'Thanks for travelling kindly.'}</Body>
        </Rise>
        <Rise d={3}>
          <Label style={{ marginTop: 16, marginBottom: 8 }}>
            You’re no longer shown to anyone. Your flight details are deleted a day after departure.
          </Label>
        </Rise>
      </View>
    </Screen>
  );
}
