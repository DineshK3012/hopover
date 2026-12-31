import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTabs } from '@/lib/tabs';

import { C, font, Icon, type IconName } from './kit';
import { hmm } from './trip-bits';

type Badge = { key: 'likes' | 'unread'; word: string };
// Chats also lights up for a new match you haven't opened, which has no messages to count yet.
const count = (b: ReturnType<typeof useTabs>['badges'], key: Badge['key']) => (key === 'unread' ? b.unread + b.new_matches : b[key]);
const TABS: Record<string, { label: string; icon: IconName; badge?: Badge }> = {
  index: { label: 'Here', icon: 'here' },
  likes: { label: 'Likes', icon: 'like', badge: { key: 'likes', word: 'new' } },
  chats: { label: 'Chats', icon: 'chat', badge: { key: 'unread', word: 'unread' } },
  you: { label: 'You', icon: 'user' },
};
const STUB = 92;
const BAR_H = 66;
const barBottom = (inset: number) => (inset ? Math.max(inset - 10, 12) : 14);
/** Room the tab bar takes at the bottom of a tab screen (its offset, its height and a gap above it). */
export function useTabSpace() {
  return barBottom(useSafeAreaInsets().bottom) + BAR_H + 12;
}

/**
 * Kit "boarding-stub nav" (dark.css .tabbar / .tab / .orb): one glass pass, tabs on the left, a
 * perforated tear line, then the trip stub with split-flap time left.
 */
export function TabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const { trip, leftMs, badges } = useTabs();
  const bottom = barBottom(insets.bottom);
  const startedMs = trip ? new Date(trip.free_until).getTime() - new Date(trip.started_at).getTime() : 1;
  const pct = trip ? Math.max(0, Math.min(1, leftMs / startedMs)) : 0;

  return (
    <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { justifyContent: 'flex-end' }]}>
      <View style={[st.bar, { bottom }]}>
        <LinearGradient pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: 24 }]}
          colors={['rgba(38,40,46,0.96)', 'rgba(10,11,13,0.98)']} />
        <View accessibilityRole="tablist" style={st.tabs}>
          {state.routes.map((route, i) => {
            const meta = TABS[route.name];
            if (!meta) return null;
            const on = state.index === i;
            const n = meta.badge ? count(badges, meta.badge.key) : 0;
            const pip = n > 0;
            const a11y = n && meta.badge ? `${meta.label}, ${n} ${meta.badge.word}` : meta.label;
            return (
              // Keyed on the selection too: a tab that changes width remounts instead of keeping a stale size.
              <Pressable key={`${route.key}:${on}`} accessibilityRole="tab" accessibilityLabel={a11y} accessibilityState={{ selected: on }}
                  onPress={() => {
                    const e = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                    if (!on && !e.defaultPrevented) navigateToTab(route.key);
                  }}
                  style={[st.tab, on ? st.tabOn : st.tabOff]}>
                  {on ? <LinearGradient pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: 17 }]} colors={['#ffffff', '#e4e6ea']} /> : null}
                  <Icon name={meta.icon} size={22} color={on ? '#000' : C.text3} />
                  {on ? <Text style={st.label}>{meta.label.toUpperCase()}</Text> : null}
                  {pip ? <View style={on ? st.pipOn : st.pip} /> : null}
              </Pressable>
            );
          })}
        </View>
        {/* tear line with the two punched notches */}
        <View pointerEvents="none" style={st.tear} />
        <View pointerEvents="none" style={[st.notch, { top: -8 }]} />
        <View pointerEvents="none" style={[st.notch, { bottom: -8 }]} />
        <Pressable accessibilityRole="button"
          accessibilityLabel={trip ? `Trip pass, ${hmm(leftMs)} left` : 'Check in at the airport'}
          onPress={() => router.push((trip ? '/trip' : '/check-in') as never)}
          style={({ pressed }) => [st.orb, pressed && { transform: [{ scale: 0.96 }] }]}>
          <Text style={st.orbLabel}>{trip ? 'TRIP' : 'CHECK IN'}</Text>
          {trip ? <Flap text={hmm(leftMs)} /> : <Icon name="plane" size={18} color={C.text1} />}
          {trip ? (
            <View style={st.track}><View style={[st.fill, { width: `${pct * 100}%` }]} /></View>
          ) : null}
        </Pressable>
      </View>
    </View>
  );
}

/** Split-flap digits (.flap): each digit on its own two-tone tile. */
export function Flap({ text, size = 14 }: { text: string; size?: number }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
      {[...text].map((ch, i) => ch === ':' ? (
        <Text key={i} style={{ fontFamily: font.monoMedium, fontSize: size, color: '#fff', opacity: 0.55, marginHorizontal: 1 }}>:</Text>
      ) : (
        <View key={i} style={{ minWidth: size * 1.08, height: size * 1.55, borderRadius: size * 0.24, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
          <LinearGradient style={StyleSheet.absoluteFill} colors={['#2b2d33', '#2b2d33', '#1c1d22', '#1c1d22']} locations={[0, 0.5, 0.5, 1]} />
          <View style={{ position: 'absolute', left: 0, right: 0, top: '50%', height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(0,0,0,0.6)' }} />
          <Text style={{ fontFamily: font.monoMedium, fontSize: size, color: '#fff', fontVariant: ['tabular-nums'] }}>{ch}</Text>
        </View>
      ))}
    </View>
  );
}

const st = StyleSheet.create({
  bar: {
    position: 'absolute', left: 14, right: 14, height: BAR_H, borderRadius: 24, flexDirection: 'row', alignItems: 'center',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)',
    shadowColor: '#000', shadowOpacity: 0.6, shadowRadius: 20, shadowOffset: { width: 0, height: 18 },
  },
  tabs: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 2, padding: 7, paddingRight: 7 },
  tab: { height: 52, minWidth: 44, borderRadius: 17, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, paddingHorizontal: 12, overflow: 'hidden' },
  tabOff: { flex: 1 },
  tabOn: { paddingHorizontal: 14, shadowColor: '#fff', shadowOpacity: 0.16, shadowRadius: 11, shadowOffset: { width: 0, height: 0 } },
  label: { fontFamily: font.monoMedium, fontSize: 12, letterSpacing: 1.4, color: '#000' },
  pip: { position: 'absolute', top: 9, right: '28%', width: 6, height: 6, borderRadius: 3, backgroundColor: '#fff', borderWidth: 2, borderColor: '#121316' },
  pipOn: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#000', marginLeft: -3 },
  tear: { position: 'absolute', top: 12, bottom: 12, right: STUB, borderLeftWidth: 1.5, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.22)' },
  notch: { position: 'absolute', right: STUB - 8, width: 16, height: 16, borderRadius: 8, backgroundColor: C.bg },
  orb: { width: STUB, height: BAR_H, alignItems: 'center', justifyContent: 'center', gap: 5 },
  orbLabel: { fontFamily: font.monoMedium, fontSize: 9, letterSpacing: 1.4, color: C.text3 },
  track: { position: 'absolute', left: 16, right: 16, bottom: 9, height: 2, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.14)', overflow: 'hidden' },
  fill: { height: 2, backgroundColor: C.text1 },
});
