import { useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import Animated, { cancelAnimation, Easing, runOnJS, useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { dial } from '@/lib/emergency';

import { font, Icon, Mono } from './kit';

const HOLD_MS = 2000;      // FR-08.5: hold 2 s, so a pocket tap can't call
const SIZE = 208, R = 100, CIRC = 2 * Math.PI * R;
const Ring = Animated.createAnimatedComponent(Circle);

/** Kit board "Emergency": a white button with a ring that fills while held; at 2 s it dials. */
export function HoldToCall({ number }: { number: string }) {
  const p = useSharedValue(0);
  const [holding, setHolding] = useState(false);
  const ring = useAnimatedProps(() => ({ strokeDashoffset: CIRC * (1 - p.value) }));

  const call = () => { setHolding(false); p.value = 0; dial(number); };
  // Screen readers can't hold: their double tap asks first, then dials.
  const confirm = () => Alert.alert(`Call ${number}?`, 'This calls emergency services.', [
    { text: 'Cancel', style: 'cancel' }, { text: `Call ${number}`, style: 'destructive', onPress: call },
  ]);
  function start() {
    setHolding(true);
    p.value = withTiming(1, { duration: HOLD_MS, easing: Easing.linear }, (done) => { if (done) runOnJS(call)(); });
  }
  function stop() {
    cancelAnimation(p);
    p.value = withTiming(0, { duration: 200 });
    setHolding(false);
  }

  return (
    <View style={{ width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={SIZE} height={SIZE} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={SIZE / 2} cy={SIZE / 2} r={R} stroke="rgba(255,255,255,0.16)" strokeWidth={4} fill="none" />
        <Ring cx={SIZE / 2} cy={SIZE / 2} r={R} stroke="#fff" strokeWidth={4} fill="none" strokeLinecap="round" strokeDasharray={`${CIRC}`} animatedProps={ring} />
      </Svg>
      <Pressable accessibilityRole="button" accessibilityLabel={`Call ${number}`}
        accessibilityHint="Double-tap to call, after a confirmation" onPressIn={start} onPressOut={stop}
        onAccessibilityAction={(e) => { if (e.nativeEvent.actionName === 'activate') confirm(); }}
        accessibilityActions={[{ name: 'activate' }]}
        style={{ width: 172, height: 172, borderRadius: 86, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', gap: 6,
          transform: [{ scale: holding ? 0.96 : 1 }], shadowColor: '#fff', shadowOpacity: 0.35, shadowRadius: 24, shadowOffset: { width: 0, height: 0 } }}>
        <Icon name="alert-circle" size={22} color="#000" />
        <Text style={{ fontFamily: font.semibold, fontSize: 44, letterSpacing: -1, color: '#000' }}>{number}</Text>
        <Mono style={{ fontSize: 12, color: '#333' }}>{holding ? 'Keep holding…' : 'Hold for 2 s'}</Mono>
      </Pressable>
    </View>
  );
}
