// Hopover "Obsidian Glass" components, ported from the design kit (layover.css). Screens use only these.
import { color as C, font, radius, silver, silverSoft, type as T } from '@hopover/design-tokens';
import MaskedView from '@react-native-masked-view/masked-view';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useCanGoBack } from 'expo-router';
import { Children, useEffect, useState, type ComponentRef, type ComponentType, type ReactElement, type ReactNode, type Ref } from 'react';
import {
  ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
  type StyleProp, type TextInputProps, type TextStyle, type ViewStyle,
} from 'react-native';
import Animated, { FadeInUp, FadeOut } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient as SvgLinear, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { useReducedMotion } from '@/lib/settings';
import { Icon, type IconName } from './icon';

export { C, font, radius };

// The package's class typing predates React 19's JSX types; the runtime component is fine.
const Masked = MaskedView as unknown as ComponentType<{ maskElement: ReactElement; children: ReactNode }>;
const SILVER = silver.colors as unknown as readonly [string, string, ...string[]];
const SILVER_AT = silver.locations as unknown as readonly [number, number, ...number[]];
export type { IconName };
export { Icon };

// ---------------------------------------------------------------- scene and layout
/** .scene: near-black with three soft light pools (top-left, right, bottom). */
export function Scene({ children }: { children: ReactNode }) {
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 100 100">
        <Defs>
          <RadialGradient id="a" cx="50%" cy="50%" r="50%"><Stop offset="0" stopColor="#fff" stopOpacity={0.1} /><Stop offset="0.7" stopColor="#fff" stopOpacity={0} /></RadialGradient>
          <RadialGradient id="b" cx="50%" cy="50%" r="50%"><Stop offset="0" stopColor="#c8ced8" stopOpacity={0.07} /><Stop offset="0.7" stopColor="#c8ced8" stopOpacity={0} /></RadialGradient>
          <RadialGradient id="c" cx="50%" cy="50%" r="50%"><Stop offset="0" stopColor="#fff" stopOpacity={0.08} /><Stop offset="0.7" stopColor="#fff" stopOpacity={0} /></RadialGradient>
        </Defs>
        <Ellipse cx="16" cy="2" rx="56" ry="42" fill="url(#a)" />
        <Ellipse cx="102" cy="34" rx="50" ry="40" fill="url(#b)" />
        <Ellipse cx="50" cy="118" rx="70" ry="56" fill="url(#c)" />
      </Svg>
      {children}
    </View>
  );
}

/** A screen: safe area, 20 px sides, optional header row, scrolling body and a pinned footer. */
export function Screen({ header, footer, children, scroll = true, scrollRef, bottomSpace }: {
  header?: ReactNode; footer?: ReactNode; children: ReactNode; scroll?: boolean;
  scrollRef?: Ref<ComponentRef<typeof ScrollView>>;
  /** Room to keep clear at the bottom, e.g. for the tab bar (replaces the bottom safe area). */
  bottomSpace?: number;
}) {
  return (
    <Scene>
      <SafeAreaView style={{ flex: 1, paddingBottom: bottomSpace ?? 0 }} edges={bottomSpace ? ['top'] : ['top', 'bottom']}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          {header ? <View style={s.header}>{header}</View> : null}
          {scroll ? (
            <ScrollView ref={scrollRef} style={{ flex: 1 }} contentContainerStyle={s.body} keyboardShouldPersistTaps="handled"
              keyboardDismissMode="interactive" showsVerticalScrollIndicator={false}>
              {children}
            </ScrollView>
          ) : <View style={[s.body, { flex: 1 }]}>{children}</View>}
          {footer ? <View style={s.footer}>{footer}</View> : null}
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Scene>
  );
}

/** Staggered fade-up entrance (.in-up .d1–.d5). */
export function Rise({ d = 0, children, style }: { d?: number; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const still = useReducedMotion();
  return <Animated.View entering={still ? undefined : FadeInUp.duration(520).delay(d * 70)} style={style}>{children}</Animated.View>;
}

// ---------------------------------------------------------------- headers
/** A header's back action: back if there's somewhere to go, else none (no arrow). */
export function useBack(): (() => void) | undefined;
/** With a fallback: always a handler, going to `fallback` when there's nothing to go back to (deep links). */
export function useBack(fallback: string): () => void;
export function useBack(fallback?: string) {
  const can = useCanGoBack();
  if (can) return () => router.back();
  return fallback ? () => router.replace(fallback as never) : undefined;
}

/** Back arrow · 9-segment progress · "3/9" (onboarding boards). */
export function StepHeader({ step, of = 9, onBack, label }: { step: number; of?: number; onBack?: () => void; label?: string }) {
  return (
    <>
      {onBack ? <IconBtn name="chev-left" label="Back" plain onPress={onBack} /> : <View style={{ width: 30 }} />}
      <View accessibilityRole="progressbar" accessibilityLabel={`Sign-up step ${step} of ${of}`}
        style={{ flex: 1, maxWidth: 200, alignSelf: 'center', marginHorizontal: 'auto', flexDirection: 'row', gap: 5 }}>
        {Array.from({ length: of }, (_, i) => (
          <View key={i} style={[s.seg, i < step && s.segOn]} />
        ))}
      </View>
      <Text style={[T.label, { fontFamily: font.mono, minWidth: 28, textAlign: 'right' }]}>{label ?? `${step}/${of}`}</Text>
    </>
  );
}

/** Back arrow, optional centred title, optional right-hand item. */
export function BackHeader({ onBack, title, right }: { onBack?: () => void; title?: string; right?: ReactNode }) {
  return (
    <>
      {onBack ? <IconBtn name="chev-left" label="Back" plain onPress={onBack} /> : <View style={{ width: 40 }} />}
      {title ? <Text numberOfLines={1} style={[T.h3, { color: C.text1, flex: right ? 1 : undefined }]}>{title}</Text> : <View style={{ flex: 1 }} />}
      {right ?? <View style={{ width: 40 }} />}
    </>
  );
}

// ---------------------------------------------------------------- type
type Part = string | { silver: string };
/**
 * Headings with the kit's silver accent: `<Title parts={['Enter the ', { silver: '6-digit' }, ' code']} />`.
 * Silver words use Instrument Serif italic with the five-stop silver gradient (.t-silver).
 */
export function Title({ parts, size = 'h1', style }: { parts: Part[] | string; size?: 'h1' | 'display' | 'h2'; style?: TextStyle }) {
  const base = { ...T[size], color: C.text1, ...style };
  const list = typeof parts === 'string' ? [parts] : parts;
  const words: { w: string; silver: boolean; br?: boolean }[] = [];
  list.forEach((p) => {
    const silverPart = typeof p !== 'string';
    const text = (typeof p === 'string' ? p : p.silver) ?? '';
    text.split('\n').forEach((line, li) => {
      if (li > 0) words.push({ w: '', silver: false, br: true });
      line.split(/(?<=\s)/).forEach((w) => w && words.push({ w, silver: silverPart }));
    });
  });
  return (
    <View accessibilityRole="header" accessible accessibilityLabel={list.map((p) => (typeof p === 'string' ? p : p.silver)).join('')}
      style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end' }}>
      {words.map((x, i) => x.br ? <View key={i} style={{ width: '100%' }} /> : x.silver
        ? <SilverText key={i} style={{ ...base, fontFamily: font.serifItalic, letterSpacing: -0.3, fontSize: (base.fontSize ?? 32) * 1.06 }}>{x.w}</SilverText>
        : <Text key={i} style={base}>{x.w}</Text>)}
    </View>
  );
}

/** Text filled with the kit's silver gradient. */
export function SilverText({ children, style }: { children: ReactNode; style?: TextStyle }) {
  return (
    <Masked maskElement={<Text style={[style, { color: '#000' }]}>{children}</Text>}>
      <LinearGradient colors={SILVER} locations={SILVER_AT} start={silver.start} end={silver.end}>
        <Text style={[style, { opacity: 0 }]}>{children}</Text>
      </LinearGradient>
    </Masked>
  );
}

export const Body = ({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) => <Text style={[T.body, style]}>{children}</Text>;
export const Small = ({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) => <Text style={[T.small, style]}>{children}</Text>;
export const Label = ({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) => <Text style={[T.label, style]}>{children}</Text>;
export const Mono = ({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) => <Text style={[{ fontFamily: font.mono, color: C.text1, fontVariant: ['tabular-nums'] }, style]}>{children}</Text>;

/** Small icon + quiet text, used for hints under fields ("Only your first name is shown."). */
export function Note({ icon, children, style }: { icon: IconName; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }, style]}>
      <View style={{ marginTop: 1 }}><Icon name={icon} size={16} color={C.text3} /></View>
      <Text style={[T.label, { fontFamily: font.regular, lineHeight: 19, flex: 1 }]}>{children}</Text>
    </View>
  );
}

// ---------------------------------------------------------------- surfaces
// react-native-svg ignores the alpha in an rgba() stop colour, so pass it as stopOpacity
const alphaOf = (c: string) => Number(/,\s*([\d.]+)\)$/.exec(c)?.[1] ?? 1);

/**
 * .glass (+ .rim): top-lit translucent fill, hairline border, soft silver edge.
 * `strong` is the denser glass used for pills and toasts on photos.
 */
export function Glass({ children, style, r = radius.l, rim, strong, onLayout }: {
  children?: ReactNode; style?: StyleProp<ViewStyle>; r?: number; rim?: boolean; strong?: boolean; onLayout?: () => void;
}) {
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  return (
    <View onLayout={(e) => { setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height }); onLayout?.(); }}
      style={[{ borderRadius: r, borderWidth: 1, borderColor: C.line2, overflow: 'hidden' }, s.glassShadow, style]}>
      <LinearGradient pointerEvents="none" style={StyleSheet.absoluteFill}
        colors={strong ? ['rgba(30,31,36,0.92)', 'rgba(14,15,18,0.92)'] : [C.glass3, C.glass1]} />
      <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: r / 2, right: r / 2, height: 1, backgroundColor: 'rgba(255,255,255,0.14)' }} />
      {rim && size ? (
        // absoluteFill sits inside the 1px border, so the edge is drawn on that inner box
        <Svg pointerEvents="none" style={StyleSheet.absoluteFill} width={size.w - 2} height={size.h - 2}>
          <Defs>
            <SvgLinear id="rim" x1="0" y1="0" x2="0" y2="1">
              {silverSoft.colors.map((c, i) => <Stop key={i} offset={silverSoft.locations[i]} stopColor="#fff" stopOpacity={alphaOf(c)} />)}
            </SvgLinear>
          </Defs>
          <Rect x={0.5} y={0.5} width={size.w - 3} height={size.h - 3} rx={Math.max(0, Math.min(r, size.h / 2, size.w / 2) - 1.5)} fill="none" stroke="url(#rim)" strokeWidth={1} />
        </Svg>
      ) : null}
      {children}
    </View>
  );
}

/** Soft white light behind a hero card (radial "closest-side" glow). */
export function Halo({ size = 360, opacity = 0.09 }: { size?: number; opacity?: number }) {
  return (
    <Svg pointerEvents="none" width={size} height={size} style={{ position: 'absolute', alignSelf: 'center' }}>
      <Defs><RadialGradient id="h" cx="50%" cy="50%" r="50%"><Stop offset="0" stopColor="#fff" stopOpacity={opacity} /><Stop offset="0.7" stopColor="#fff" stopOpacity={0} /></RadialGradient></Defs>
      <Rect width={size} height={size} fill="url(#h)" />
    </Svg>
  );
}

// ---------------------------------------------------------------- controls
type BtnKind = 'primary' | 'glass' | 'ghost' | 'danger' | 'dashed';
export function Btn({ title, onPress, kind = 'primary', icon, iconRight, busy, disabled, sm, style, label }: {
  title: string; onPress?: () => void; kind?: BtnKind; icon?: IconName; iconRight?: IconName; busy?: boolean; disabled?: boolean;
  sm?: boolean; style?: StyleProp<ViewStyle>; label?: string;
}) {
  const off = disabled || busy;
  const fg = kind === 'primary' ? '#000' : kind === 'ghost' ? C.text2 : '#fff';
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label ?? title} accessibilityState={{ disabled: !!off, busy: !!busy }}
      onPress={onPress} disabled={off}
      style={({ pressed }) => [s.btn, sm && s.btnSm, s[kind], off && { opacity: 0.32 }, pressed && { transform: [{ scale: 0.97 }] }, style]}>
      {kind === 'glass' ? <LinearGradient pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: 999 }]} colors={['rgba(255,255,255,0.09)', 'rgba(255,255,255,0.05)']} /> : null}
      {busy ? <ActivityIndicator color={fg} /> : (
        <>
          {icon ? <Icon name={icon} size={sm ? 16 : 20} color={fg} /> : null}
          <Text style={[s.btnText, sm && { fontSize: 14 }, { color: fg }]}>{title}</Text>
          {iconRight ? <Icon name={iconRight} size={18} color={fg} /> : null}
        </>
      )}
    </Pressable>
  );
}

/** .icon-btn: 44 px glass circle; `plain` is the transparent header version, `solid` the white one. */
export function IconBtn({ name, onPress, label, plain, solid, size = 44 }: { name: IconName; onPress?: () => void; label: string; plain?: boolean; solid?: boolean; size?: number }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={plain ? 8 : 0}
      style={({ pressed }) => [{
        width: plain ? 40 : size, height: plain ? 40 : size, borderRadius: 999, alignItems: 'center', justifyContent: 'center',
        marginLeft: plain ? -10 : 0,
        backgroundColor: solid ? '#fff' : plain ? 'transparent' : C.glass2, borderWidth: plain ? 0 : 1, borderColor: solid ? '#fff' : C.line2,
      }, pressed && { transform: [{ scale: 0.92 }] }]}>
      <Icon name={name} size={20} color={solid ? '#000' : '#fff'} />
    </Pressable>
  );
}

/** .chip (30 px) and the larger tag chips (36–44 px). `on` is white, `outline` dashed. */
export function Chip({ title, icon, on, outline, onPress, h = 30, mono, style, live }: {
  title: string; icon?: IconName; on?: boolean; outline?: boolean; onPress?: () => void; h?: number; mono?: boolean;
  style?: StyleProp<ViewStyle>; live?: boolean;
}) {
  const fg = on ? '#000' : C.text1;
  const inner = (
    <>
      {live ? <LiveDot dark={on} /> : null}
      {icon ? <Icon name={icon} size={14} color={fg} /> : null}
      <Text style={{ fontFamily: mono ? font.mono : font.medium, fontSize: h >= 36 ? 14 : 13, color: fg }}>{title}</Text>
    </>
  );
  const st = [s.chip, { height: h, paddingHorizontal: h >= 36 ? 14 : 12 }, on && s.chipOn, outline && s.chipOutline, style];
  return onPress ? (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: !!on }} onPress={onPress}
      style={({ pressed }) => [st, pressed && { transform: [{ scale: 0.96 }] }]}>{inner}</Pressable>
  ) : <View style={st}>{inner}</View>;
}

export function LiveDot({ dark }: { dark?: boolean }) {
  return <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: dark ? '#000' : '#fff', shadowColor: '#fff', shadowOpacity: dark ? 0 : 0.8, shadowRadius: 6, shadowOffset: { width: 0, height: 0 } }} />;
}

/** .seg: pill segmented control. */
export function Seg<T extends string>({ options, value, onChange, label }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; label: string }) {
  return (
    <View accessibilityRole="tablist" accessibilityLabel={label} style={s.segWrap}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={o.value} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => onChange(o.value)}
            style={[s.segBtn, on && s.segBtnOn]}>
            <Text style={{ fontFamily: font.medium, fontSize: 14, color: on ? '#000' : C.text3 }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** .field: label, 56 px glass input, optional hint. */
export function Field(props: TextInputProps & { label?: string; hint?: ReactNode; big?: boolean; mono?: boolean; center?: boolean; ref?: Ref<ComponentRef<typeof TextInput>> }) {
  const { label, hint, big, mono, center, style, ...rest } = props;
  const [focus, setFocus] = useState(false);
  return (
    <View style={{ gap: 8 }}>
      {label ? <Text style={T.label}>{label}</Text> : null}
      <TextInput placeholderTextColor={C.text3} selectionColor="#fff" accessibilityLabel={label} {...rest}
        onFocus={(e) => { setFocus(true); rest.onFocus?.(e); }} onBlur={(e) => { setFocus(false); rest.onBlur?.(e); }}
        style={[s.input, big && s.inputBig, mono && { fontFamily: font.mono, fontSize: 20 }, center && { textAlign: 'center' }, focus && { backgroundColor: C.glass2 }, style]} />
      {hint}
    </View>
  );
}

/** Six code boxes over a hidden input (.otp / .vc-otp). */
export function CodeBoxes({ value, onChange, onDone, autoFocus }: { value: string; onChange: (v: string) => void; onDone?: (v: string) => void; autoFocus?: boolean }) {
  const [focus, setFocus] = useState(false);
  return (
    <View>
      <View style={{ flexDirection: 'row', gap: 8 }} pointerEvents="none">
        {Array.from({ length: 6 }, (_, i) => {
          const ch = value[i];
          const cur = focus && i === Math.min(value.length, 5) && !ch;
          return (
            <View key={i} style={[s.otp, ch ? s.otpFilled : null, cur && { borderColor: C.line3 }]}>
              {ch ? <Text style={{ fontFamily: font.monoMedium, fontSize: 26, color: '#fff' }}>{ch}</Text>
                : cur ? <View style={{ width: 2, height: 26, backgroundColor: '#fff' }} /> : null}
            </View>
          );
        })}
      </View>
      <TextInput value={value} autoFocus={autoFocus} keyboardType="number-pad" textContentType="oneTimeCode" autoComplete="one-time-code"
        maxLength={6} caretHidden accessibilityLabel="6-digit code" onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}
        onChangeText={(t) => { const v = t.replace(/\D/g, '').slice(0, 6); onChange(v); if (v.length === 6) onDone?.(v); }}
        style={[StyleSheet.absoluteFill, { opacity: 0.02, color: 'transparent' }]} />
    </View>
  );
}

/** The same six boxes, read-only: a code to show (a voucher at the counter). */
export function CodeCells({ value }: { value: string }) {
  return (
    <View accessible accessibilityLabel={`Code ${value.split('').join(' ')}`} style={{ flexDirection: 'row', gap: 8, alignSelf: 'stretch' }}>
      {value.split('').map((ch, i) => (
        <View key={i} style={[s.otp, s.otpFilled]}><Text style={{ fontFamily: font.monoMedium, fontSize: 26, color: '#fff' }}>{ch}</Text></View>
      ))}
    </View>
  );
}

/** A label and its value on one line (offer facts, a receipt). `strong` for a total. */
export function Fact({ k, v, strong }: { k: string; v: string; strong?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
      <Text style={{ fontFamily: strong ? font.semibold : font.regular, fontSize: 15, color: strong ? '#fff' : C.text3, flex: 1 }}>{k}</Text>
      <Text style={{ fontFamily: font.mono, fontSize: 15, color: '#fff' }}>{v}</Text>
    </View>
  );
}

/** 44 px rounded icon tile (white for the chosen option, glass otherwise). */
export function Tile({ icon, on, size = 44, dashed }: { icon: IconName; on?: boolean; size?: number; dashed?: boolean }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size >= 56 ? 18 : size >= 44 ? 14 : 12, alignItems: 'center', justifyContent: 'center',
      backgroundColor: on ? '#fff' : C.glass2, borderWidth: 1, borderColor: on ? '#fff' : C.line2, borderStyle: dashed ? 'dashed' : 'solid',
      shadowColor: '#fff', shadowOpacity: on ? 0.25 : 0, shadowRadius: 12, shadowOffset: { width: 0, height: 0 } }}>
      <Icon name={icon} size={size >= 56 ? 24 : 20} color={on ? '#000' : '#fff'} />
    </View>
  );
}

/** Round check mark: white when chosen, outlined when not (.ck). */
export function Check({ on, size = 28 }: { on: boolean; size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center',
      backgroundColor: on ? '#fff' : 'transparent', borderWidth: 1.5, borderColor: on ? '#fff' : C.line3 }}>
      {on ? <Icon name="check" size={size * 0.6} color="#000" strokeWidth={2.2} /> : null}
    </View>
  );
}

/** Square checkbox (house rules). */
export function Checkbox({ on }: { on: boolean }) {
  return (
    <View style={{ width: 24, height: 24, borderRadius: 8, alignItems: 'center', justifyContent: 'center',
      backgroundColor: on ? '#fff' : 'transparent', borderWidth: 1.5, borderColor: on ? '#fff' : C.line3 }}>
      {on ? <Icon name="check" size={15} color="#000" strokeWidth={2.4} /> : null}
    </View>
  );
}

/** .badge-verified: silver disc with a black check. */
export function Verified({ size = 20 }: { size?: number }) {
  return (
    <LinearGradient colors={SILVER} locations={SILVER_AT} start={silver.start} end={silver.end}
      style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name="check" size={size * 0.62} color="#000" strokeWidth={2.2} />
    </LinearGradient>
  );
}

/** Kit switch: 52×32 pill, white knob. */
export function Toggle({ value, onChange, label, disabled }: { value: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <Pressable accessibilityRole="switch" accessibilityLabel={label} accessibilityState={{ checked: value, disabled: !!disabled }}
      disabled={disabled} onPress={() => onChange(!value)}
      style={{ width: 52, height: 32, borderRadius: 16, padding: 3, backgroundColor: value ? '#fff' : C.glass2, borderWidth: 1,
        borderColor: value ? '#fff' : C.line2, alignItems: value ? 'flex-end' : 'flex-start', opacity: disabled ? 0.4 : 1 }}>
      <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: value ? '#000' : 'rgba(255,255,255,0.55)' }} />
    </Pressable>
  );
}

/** Round photo in a white ring, with a person icon when there's no photo (match, chats, chat header). */
export function Avatar({ uri, size, label, ring = true }: { uri?: string; size: number; label?: string; ring?: boolean }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, padding: ring ? Math.max(2, size * 0.03) : 0, backgroundColor: ring ? 'rgba(255,255,255,0.85)' : 'transparent' }}>
      {uri ? <Image source={{ uri }} style={{ flex: 1, borderRadius: size / 2 }} contentFit="cover" accessibilityLabel={label ? `${label}’s photo` : undefined} />
        : <View style={{ flex: 1, borderRadius: size / 2, backgroundColor: C.glass2, alignItems: 'center', justifyContent: 'center' }}><Icon name="user" size={size * 0.4} /></View>}
    </View>
  );
}

/**
 * The bottom sheet's frame (like, connect, meetup): dimmed backdrop that closes it, a solid glass panel
 * with a grabber, lifted above the keyboard. Put it inside a <Modal transparent animationType="slide">.
 */
export function SheetFrame({ onClose, children, style }: { onClose: () => void; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, justifyContent: 'flex-end' }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Close" style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.6)' }]} onPress={onClose} />
      <Glass strong rim r={30} style={[{ margin: 10, marginBottom: 28, padding: 18, gap: 14, backgroundColor: C.bg }, style]}>
        <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: C.line3, marginTop: -6 }} />
        {children}
      </Glass>
    </KeyboardAvoidingView>
  );
}

/** A glass card of rows split by hairlines (blocked people, your reports). */
/**
 * A list of rows split by hairlines (settings, blocked people, your reports). Flat on purpose: lists
 * carry content, so the glass and rim are kept for the one main card on a screen.
 */
export function GlassList({ children }: { children: ReactNode }) {
  return (
    <View style={{ paddingHorizontal: 14, borderRadius: 18, backgroundColor: C.glass1, borderWidth: 1, borderColor: C.line1 }}>
      {Children.toArray(children).map((c, i) => <View key={i} style={{ borderTopWidth: i ? 1 : 0, borderColor: C.line1 }}>{c}</View>)}
    </View>
  );
}

/** One list row: optional lead (avatar, icon), a title, a line under it, and something on the right. */
export function ListRow({ lead, title, sub, right }: { lead?: ReactNode; title: string; sub?: ReactNode; right?: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 }}>
      {lead}
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: font.semibold, fontSize: 15, color: '#fff' }}>{title}</Text>
        {typeof sub === 'string' ? <Text style={{ fontFamily: font.mono, fontSize: 12, color: C.text3 }}>{sub}</Text> : sub}
      </View>
      {right}
    </View>
  );
}

/** A tappable row with an optional icon tile, a title, a line under it and a chevron (safety tools, emergency, settings). */
export function ActionRow({ icon, title, sub, right, onPress, style }: {
  /** Leave it out in settings-style lists, where a tile on every row only adds noise. */
  icon?: IconName; title: string; sub: string; right?: ReactNode; onPress?: () => void; style?: StyleProp<ViewStyle>;
}) {
  return (
    // Only a tappable row is one accessible element; otherwise its parts (like a switch) stay reachable.
    <Pressable accessible={!!onPress} accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={onPress ? `${title}. ${sub}` : undefined} disabled={!onPress} onPress={onPress}
      style={({ pressed }) => [style, pressed && { opacity: 0.7 }]}>
      <ListRow lead={icon ? <Tile icon={icon} size={36} /> : undefined} title={title} sub={<Text style={T.small}>{sub}</Text>}
        right={right ?? (onPress ? <Icon name="chev-right" size={18} color={C.text3} /> : null)} />
    </Pressable>
  );
}

/**
 * The approved brand lockup (brand canvas "Hopover"): the hop-h mark, whose shoulder hops down in
 * dots and lands as the meeting point, and the wordmark. `word={false}` for the mark alone.
 */
export function Logo({ size = 22, word = true }: { size?: number; word?: boolean }) {
  return (
    <View accessible accessibilityRole="image" accessibilityLabel="Hopover" style={{ flexDirection: 'row', alignItems: 'center', gap: size * 0.32 }}>
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <G fill="none" stroke="#fff" strokeWidth={12.5} strokeLinecap="round">
          <Path d="M27 12 V 88" />
          <Path d="M27 60 C 27 40, 40 31, 52 31 C 64 31, 72.6 38.5, 73.5 47" />
        </G>
        <Circle cx={73.6} cy={58.6} r={3.2} fill="#fff" />
        <Circle cx={73.6} cy={72} r={3.4} fill="#fff" />
        <Circle cx={73.6} cy={88} r={6.25} fill="#fff" />
      </Svg>
      {word ? <Text style={{ fontFamily: font.semibold, fontSize: size * 0.82, letterSpacing: -0.05 * size * 0.82, color: '#fff' }}>hopover</Text> : null}
    </View>
  );
}

/** A short confirmation pill near the top of the screen ("Like sent"); calls onHide after `ms`. */
export function Toast({ text, icon = 'check', onHide, ms = 1800 }: { text: string; icon?: IconName; onHide: () => void; ms?: number }) {
  const still = useReducedMotion();
  useEffect(() => { const t = setTimeout(onHide, ms); return () => clearTimeout(t); }, [text, onHide, ms]);
  return (
    <Animated.View pointerEvents="none" accessibilityLiveRegion="polite" entering={still ? undefined : FadeInUp.duration(260)}
      exiting={still ? undefined : FadeOut.duration(200)} style={{ position: 'absolute', top: 112, left: 0, right: 0, alignItems: 'center' }}>
      <Glass strong rim r={999} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10, paddingHorizontal: 16 }}>
        <Icon name={icon} size={16} />
        <Text style={{ fontFamily: font.medium, fontSize: 14, color: '#fff' }}>{text}</Text>
      </Glass>
    </Animated.View>
  );
}

/** A round glass disc with an icon, for empty states. */
export function CircleIcon({ name, size = 56 }: { name: IconName; size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: C.glass2, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={name} size={size * 0.43} />
    </View>
  );
}

/** Centred spinner for a screen or panel that's still loading. */
export function Loading() {
  return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color="#fff" /></View>;
}

/** Empty state: art, a title whose last word is serif italic, a line of text, then actions. */
/**
 * Nothing here yet: a plain statement of where you stand and what to do next, centred in the space
 * it has, with its actions side by side under it (no stock illustration). Say something true about
 * this moment, not a generic line.
 */
export function EmptyState({ title, body, children, inset = 0 }: {
  title: string; body: string; children?: ReactNode;
  /** Extra side padding on lists with narrower padding. */
  inset?: number;
}) {
  return (
    <Rise style={{ flex: 1, justifyContent: 'center', alignItems: 'center', gap: 10, paddingHorizontal: 12 + inset, paddingBottom: 40 }}>
      <Text accessibilityRole="header" style={{ fontFamily: font.semibold, fontSize: 24, letterSpacing: -0.4, color: '#fff', textAlign: 'center' }}>{title}</Text>
      <Text style={[T.body, { textAlign: 'center' }]}>{body}</Text>
      {children ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10, marginTop: 8 }}>{children}</View> : null}
    </Rise>
  );
}

export function ErrorText({ children }: { children: ReactNode }) {
  return (
    <View accessibilityRole="alert" style={{ flexDirection: 'row', gap: 10, padding: 14, borderRadius: radius.m, borderWidth: 1.5, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.6)' }}>
      <Icon name="alert-circle" size={18} color="#fff" />
      <Text style={[T.small, { color: '#fff', flex: 1 }]}>{children}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 16, height: 44, paddingHorizontal: 20, marginTop: 6 },
  body: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 16, flexGrow: 1 },
  footer: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 8, gap: 4 },
  seg: { flex: 1, height: 2.5, borderRadius: 3, backgroundColor: C.line2 },
  segOn: { backgroundColor: '#fff', shadowColor: '#fff', shadowOpacity: 0.6, shadowRadius: 4, shadowOffset: { width: 0, height: 0 } },
  glassShadow: { shadowColor: '#000', shadowOpacity: 0.45, shadowRadius: 12, shadowOffset: { width: 0, height: 8 } },
  btn: { minHeight: 52, borderRadius: 999, paddingHorizontal: 22, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, overflow: 'hidden' },
  btnSm: { minHeight: 40, paddingHorizontal: 16 },
  btnText: { fontFamily: font.semibold, fontSize: 16, letterSpacing: -0.16 },
  primary: { backgroundColor: '#fff', shadowColor: '#fff', shadowOpacity: 0.18, shadowRadius: 14, shadowOffset: { width: 0, height: 0 } },
  glass: { borderWidth: 1, borderColor: C.line2 },
  ghost: { minHeight: 44, backgroundColor: 'transparent', paddingHorizontal: 14 },
  danger: { backgroundColor: 'transparent', borderWidth: 1, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.5)' },
  dashed: { backgroundColor: 'transparent', borderWidth: 1.5, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.32)' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, backgroundColor: C.glass2, borderWidth: 1, borderColor: C.line2, alignSelf: 'flex-start' },
  chipOn: { backgroundColor: '#fff', borderColor: '#fff' },
  chipOutline: { backgroundColor: 'transparent', borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.45)' },
  segWrap: { flexDirection: 'row', padding: 4, borderRadius: 999, backgroundColor: C.glass1, borderWidth: 1, borderColor: C.line1 },
  segBtn: { flex: 1, minHeight: 40, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  segBtnOn: { backgroundColor: '#fff', shadowColor: '#fff', shadowOpacity: 0.2, shadowRadius: 10, shadowOffset: { width: 0, height: 0 } },
  input: { minHeight: 56, borderRadius: radius.m, borderWidth: 1, borderColor: C.line2, backgroundColor: C.glass1, color: '#fff',
    fontFamily: font.regular, fontSize: 17, paddingHorizontal: 18, paddingVertical: 14 },
  inputBig: { minHeight: 64, fontSize: 22, fontFamily: font.medium, letterSpacing: -0.2 },
  otp: { flex: 1, height: 64, borderRadius: radius.s, borderWidth: 1, borderColor: C.line2, backgroundColor: C.glass1, alignItems: 'center', justifyContent: 'center' },
  otpFilled: { backgroundColor: C.glass2, borderColor: C.line3 },
});
