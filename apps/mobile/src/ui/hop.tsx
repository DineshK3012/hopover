// Minimal building blocks in the Hopover kit's look (dark, white primary, glass surfaces).
// The full design-token package replaces this later (HOP-014).
import type { ComponentRef, ReactNode, Ref } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextInputProps, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export const C = {
  bg: '#000000',
  text: '#FFFFFF',
  text2: 'rgba(255,255,255,0.72)',
  text3: 'rgba(255,255,255,0.5)',
  glass1: 'rgba(255,255,255,0.06)',
  glass2: 'rgba(255,255,255,0.1)',
  line2: 'rgba(255,255,255,0.16)',
  line3: 'rgba(255,255,255,0.28)',
};

export function Screen({ children, footer, scroll, top, scrollRef }: { children: ReactNode; footer?: ReactNode; scroll?: boolean; top?: ReactNode; scrollRef?: Ref<ComponentRef<typeof ScrollView>> }) {
  return (
    <SafeAreaView style={s.screen} edges={['top', 'bottom']}>
      {/* Keeps the footer buttons above the keyboard. */}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {top ? <View style={s.top}>{top}</View> : null}
        {scroll
          ? <ScrollView ref={scrollRef} keyboardDismissMode="interactive" automaticallyAdjustKeyboardInsets style={{ flex: 1 }} contentContainerStyle={[s.body, { flexGrow: 1, paddingBottom: 16 }]} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>{children}</ScrollView>
          : <View style={s.body}>{children}</View>}
        {footer ? <View style={s.footer}>{footer}</View> : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export const H1 = ({ children }: { children: ReactNode }) => <Text accessibilityRole="header" style={s.h1}>{children}</Text>;
export const Body = ({ children, style }: { children: ReactNode; style?: object }) => <Text style={[s.body2, style]}>{children}</Text>;
export const Label = ({ children }: { children: ReactNode }) => <Text style={s.label}>{children}</Text>;

export function Button({ title, onPress, kind = 'primary', busy, disabled }: { title: string; onPress: () => void; kind?: 'primary' | 'glass' | 'ghost'; busy?: boolean; disabled?: boolean }) {
  const off = disabled || busy;
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: !!off, busy: !!busy }} onPress={onPress} disabled={off}
      style={({ pressed }) => [s.btn, kind === 'primary' ? s.btnPrimary : kind === 'glass' ? s.btnGlass : s.btnGhost, off && s.off, pressed && s.pressed]}>
      {busy ? <ActivityIndicator color={kind === 'primary' ? '#000' : '#fff'} /> :
        <Text style={[s.btnText, kind === 'primary' && { color: '#000' }, kind === 'ghost' && { color: C.text2 }]}>{title}</Text>}
    </Pressable>
  );
}

export function Chip({ title, on, onPress, sub }: { title: string; on: boolean; onPress: () => void; sub?: string }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} onPress={onPress} style={[s.chip, on && s.chipOn]}>
      <Text style={[s.chipText, on && { color: '#000' }]}>{title}</Text>
      {sub ? <Text style={[s.chipSub, on && { color: 'rgba(0,0,0,0.6)' }]}>{sub}</Text> : null}
    </Pressable>
  );
}

export function Field(props: TextInputProps & { label: string; ref?: Ref<ComponentRef<typeof TextInput>> }) {
  const { label, style, ...rest } = props;
  return (
    <View style={{ gap: 8 }}>
      <Label>{label}</Label>
      <TextInput placeholderTextColor={C.text3} style={[s.input, style]} {...rest} />
    </View>
  );
}

export const Card = ({ children, style }: { children: ReactNode; style?: ViewStyle }) => <View style={[s.card, style]}>{children}</View>;
export const ErrorText = ({ children }: { children: ReactNode }) => <Text accessibilityRole="alert" style={s.error}>{children}</Text>;

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  body: { flex: 1, paddingHorizontal: 20, paddingTop: 24, gap: 14 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingTop: 4, minHeight: 44 },
  footer: { paddingHorizontal: 20, paddingBottom: 12, gap: 8 },
  h1: { color: C.text, fontSize: 32, lineHeight: 35, fontWeight: '600', letterSpacing: -0.9 },
  body2: { color: C.text2, fontSize: 16, lineHeight: 24 },
  label: { color: C.text3, fontSize: 13, fontWeight: '500' },
  btn: { minHeight: 52, borderRadius: 999, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  btnPrimary: { backgroundColor: '#fff' },
  btnGlass: { backgroundColor: C.glass2, borderWidth: 1, borderColor: C.line2 },
  btnGhost: { backgroundColor: 'transparent', minHeight: 44 },
  btnText: { color: C.text, fontSize: 16, fontWeight: '600' },
  off: { opacity: 0.32 },
  pressed: { transform: [{ scale: 0.97 }] },
  chip: { minHeight: 44, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 16, borderWidth: 1, borderColor: C.line2, backgroundColor: C.glass1, justifyContent: 'center' },
  chipOn: { backgroundColor: '#fff', borderColor: '#fff' },
  chipText: { color: C.text, fontSize: 15, fontWeight: '500' },
  chipSub: { color: C.text3, fontSize: 12, marginTop: 2 },
  input: { minHeight: 54, borderRadius: 14, borderWidth: 1, borderColor: C.line2, backgroundColor: C.glass1, color: C.text, fontSize: 18, paddingHorizontal: 16 },
  card: { borderRadius: 22, borderWidth: 1, borderColor: C.line2, backgroundColor: C.glass1, padding: 18, gap: 8 },
  error: { color: C.text, fontSize: 14, lineHeight: 20, borderLeftWidth: 2, borderLeftColor: '#fff', paddingLeft: 10 },
});

/** Back arrow plus "Step n of m", as on the kit's onboarding boards. */
export function StepBar({ step, of, onBack }: { step: number; of: number; onBack?: () => void }) {
  return (
    <>
      {onBack ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onBack} hitSlop={8}
          style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: C.glass1, borderWidth: 1, borderColor: C.line2 }}>
          <Text style={{ color: C.text, fontSize: 22, marginTop: -2 }}>‹</Text>
        </Pressable>
      ) : <View style={{ width: 44 }} />}
      <Text accessibilityLabel={`Step ${step} of ${of}`} style={{ color: C.text3, fontSize: 13, fontVariant: ['tabular-nums'], paddingRight: 8 }}>{step}/{of}</Text>
    </>
  );
}
