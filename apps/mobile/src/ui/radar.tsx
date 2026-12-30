import Svg, { Circle, Path } from 'react-native-svg';

/** The check-in radar: three rings, a sweep and (by default) a centre dot. */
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
