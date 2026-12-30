import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';

import { stepOf } from '@/lib/flow';
import { Btn, C, Chip, Glass, Icon, Rise, Screen, Small, StepHeader, Title, type IconName } from '@/ui/kit';

const POINTS: [IconName, string][] = [
  ['eye', 'Only while Hopover is open, unless you turn on emergency sharing'],
  ['pin', 'Others see your zone, never your gate or seat'],
  ['clock', 'Turns off automatically after your flight'],
];

// Step 8 · kit board "Location-permission": asks for "while using the app" only.
export default function LocationStep() {
  const [busy, setBusy] = useState(false);
  const next = () => router.replace('/onboarding/rules' as never);
  async function allow() {
    setBusy(true);
    try { await Location.requestForegroundPermissionsAsync(); } finally { setBusy(false); next(); }
  }
  return (
    <Screen scroll={false} header={<StepHeader step={stepOf('location')} onBack={router.canGoBack() ? () => router.back() : undefined} />}
      footer={<>
        <Btn title="Allow location" onPress={allow} busy={busy} />
        <Btn title="Not now" kind="ghost" onPress={next} />
      </>}>
      <Rise style={{ flex: 1, minHeight: 0, marginTop: 24 }}>
        <Glass rim r={28} style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <TerminalMap />
          <Radar />
          <View style={{ position: 'absolute', bottom: 16 }}><Chip title="Zone B · after security" h={32} /></View>
        </Glass>
      </Rise>
      <Rise d={1} style={{ marginTop: 28 }}><Title parts="We only check you’re at the airport" /></Rise>
      <Rise d={2} style={{ gap: 6, marginTop: 16 }}>
        {POINTS.map(([icon, text]) => (
          <View key={text} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 44 }}>
            <View style={{ width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: C.glass2, borderWidth: 1, borderColor: C.line2 }}>
              <Icon name={icon} size={18} />
            </View>
            <Small style={{ color: '#fff', flex: 1 }}>{text}</Small>
          </View>
        ))}
      </Rise>
    </Screen>
  );
}

/** Kit radar: three rings, a sweep wedge and a glowing dot. */
// Kit backdrop: a sketch of the terminal (two hallway lines, four piers, the zone you're in, dashed) behind the radar.
function TerminalMap() {
  const line = 'rgba(255,255,255,0.12)';
  return (
    <Svg width="100%" height="100%" viewBox="0 0 340 300" preserveAspectRatio="xMidYMid slice" style={{ position: 'absolute' }}>
      <Line x1={0} y1={139} x2={340} y2={139} stroke={line} />
      <Line x1={0} y1={161} x2={340} y2={161} stroke={line} />
      {[28, 112, 202, 286].map((x) => <Rect key={x} x={x} y={50} width={26} height={200} stroke={line} fill="none" />)}
      <Rect x={144} y={109} width={52} height={82} stroke="rgba(255,255,255,0.35)" strokeDasharray="4 4" fill="none" />
    </Svg>
  );
}

export function Radar({ size = 220, dot = true }: { size?: number; dot?: boolean }) {
  const r = size / 2;
  return (
    <Svg width={size} height={size}>
      {[1, 0.68, 0.36].map((k) => <Circle key={k} cx={r} cy={r} r={r * k - 1} stroke="rgba(255,255,255,0.14)" strokeWidth={1} fill="none" />)}
      <Path d={`M${r} ${r} L${r} 1 A${r - 1} ${r - 1} 0 0 1 ${r + (r - 1) * Math.sin(Math.PI / 3)} ${r - (r - 1) * Math.cos(Math.PI / 3)} Z`} fill="rgba(255,255,255,0.08)" />
      {dot ? <Circle cx={r} cy={r} r={14} fill="rgba(255,255,255,0.14)" /> : null}
      {dot ? <Circle cx={r} cy={r} r={8} fill="#fff" /> : null}
    </Svg>
  );
}
