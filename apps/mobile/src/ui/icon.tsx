import type { ReactNode } from 'react';
import Svg, { Circle, G, Path } from 'react-native-svg';

import { ICONS, type IconName, type IconNode } from './icon-data';

export type { IconName };

/** The kit's "Gate" icons: 24×24, 1.6 stroke, round caps (.ico in layover.css). */
export function Icon({ name, size = 20, color = '#fff', strokeWidth = 1.6 }: { name: IconName; size?: number; color?: string; strokeWidth?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
      {render(ICONS[name] as readonly IconNode[], color)}
    </Svg>
  );
}

// Rebuilds the flat node list (with "/g" closers) into nested SVG elements.
function render(nodes: readonly IconNode[], color: string): ReactNode[] {
  const root: ReactNode[] = [];
  const stack: { transform?: string; kids: ReactNode[] }[] = [];
  const push = (n: ReactNode) => (stack.length ? stack[stack.length - 1]!.kids : root).push(n);
  nodes.forEach((n, i) => {
    const fill = n.fill === 'currentColor' ? color : n.fill;
    const stroke = n.stroke === 'none' ? 'none' : undefined;
    if (n.t === 'g') stack.push({ transform: n.transform, kids: [] });
    else if (n.t === '/g') {
      const g = stack.pop()!;
      push(<G key={i} {...gTransform(g.transform)}>{g.kids}</G>);
    } else if (n.t === 'path') push(<Path key={i} d={n.d} fill={fill} stroke={stroke} transform={n.transform} />);
    else if (n.t === 'circle') push(<Circle key={i} cx={n.cx} cy={n.cy} r={n.r} fill={fill} stroke={stroke} />);
  });
  return root;
}

// react-native-svg mis-draws a string transform on <G>, so the kit's "rotate(a cx cy)" becomes rotation + origin.
function gTransform(t?: string): { rotation?: number; origin?: string } {
  const m = t?.match(/^rotate\(\s*(-?[\d.]+)(?:[\s,]+(-?[\d.]+)[\s,]+(-?[\d.]+))?\s*\)$/);
  if (!m) return {};
  return { rotation: Number(m[1]), origin: `${m[2] ?? 0}, ${m[3] ?? 0}` };
}
