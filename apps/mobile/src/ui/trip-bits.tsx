import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { font, Glass, Mono, Rise, Small } from './kit';

export const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
export const mmss = (ms: number) => {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
};
/** "1:12" for an hour and twelve minutes. */
export const hmm = (ms: number) => {
  const min = Math.max(0, Math.ceil(ms / 60_000));
  return `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')}`;
};

export function Ring({ size, pct, stroke, children }: { size: number; pct: number; stroke: number; children?: ReactNode }) {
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

/** Kit board "Leaving-soon": the banner for the last ten minutes. */
export function LeavingSoon({ leftMs, until }: { leftMs: number; until: Date }) {
  if (leftMs > 10 * 60_000) return null;
  return (
    <Rise>
      <Glass strong rim r={22} style={{ marginTop: 8, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <Ring size={52} pct={leftMs / (10 * 60_000)} stroke={3}>
          <Mono style={{ fontSize: 13 }}>{mmss(leftMs)}</Mono>
        </Ring>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: font.semibold, fontSize: 15, color: '#fff' }}>Leaving soon: {Math.max(0, Math.ceil(leftMs / 60_000))} min left</Text>
          <Small style={{ marginTop: 2 }}>No one new will see you after {hhmm(until)}.</Small>
        </View>
      </Glass>
    </Rise>
  );
}
