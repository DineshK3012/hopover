import { silver } from '@hopover/design-tokens';
import { LinearGradient } from 'expo-linear-gradient';
import { Redirect, router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, PanResponder, Text, View } from 'react-native';

import { boardingFor, checkIn, saveFlight, type Intent } from '@/lib/api';
import { clearDraft, getDraft } from '@/lib/checkin-draft';
import { useMe } from '@/lib/me';
import { Btn, C, Chip, ErrorText, font, Glass, Icon, IconBtn, Label, Mono, Rise, Screen, SilverText, Small, Title } from '@/ui/kit';

const MIN = 15, MAX = 180, STEP = 15;
const QUICK = [30, 45, 60, 120];
const SILVER = silver.colors as unknown as readonly [string, string, ...string[]];

export function bigTime(mins: number): { num: string; unit: string } {
  if (mins < 60) return { num: `~${mins}`, unit: 'min' };
  const h = Math.round((mins / 60) * 2) / 2;
  return { num: `~${Number.isInteger(h) ? h : h.toFixed(1)}`, unit: 'h' };
}

// Kit board "Time-window": how long you're free, then go live. With a flight, free time ends by boarding.
export default function TimeWindow() {
  const { me } = useMe();
  const { fix, where, zone, flight } = getDraft();
  const visible = me && me.has_account ? me.profiles.map((p) => p.intent) : [];
  const [openedAt] = useState(() => Date.now());
  const boarding = flight ? boardingFor(flight.departsAt) : null;
  const max = boarding ? Math.min(MAX, Math.max(MIN, Math.floor((boarding.getTime() - openedAt) / 60_000 / STEP) * STEP)) : MAX;
  const [mins, setMins] = useState(() => Math.min(45, max));
  const [intents, setIntents] = useState<Intent[]>(visible.includes('dating') ? ['dating'] : visible.slice(0, 1));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [width, setWidth] = useState(1);
  const clamp = (v: number) => Math.min(max, Math.max(MIN, Math.round(v / STEP) * STEP));
  const pan = useMemo(() => {
    const at = (x: number) => Math.min(max, Math.max(MIN, Math.round((MIN + (x / width) * (max - MIN)) / STEP) * STEP));
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderGrant: (e) => setMins(at(e.nativeEvent.locationX)),
      onPanResponderMove: (e) => setMins(at(e.nativeEvent.locationX)),
    });
  }, [width, max]);

  if (!where || !zone || !fix) return <Redirect href={'/check-in' as never} />;
  const t = bigTime(mins);
  const pct = max > MIN ? (mins - MIN) / (max - MIN) : 1;
  const flip = (i: Intent) => setIntents((cur) => (cur.includes(i) ? cur.filter((x) => x !== i) : [...cur, i]));

  async function goLive() {
    if (!fix || !zone) return;
    setBusy(true); setError(null);
    try {
      await checkIn(fix, zone.id, minutesFromNow(mins), intents);
      if (flight) {
        try { await saveFlight(flight); } catch (e) { Alert.alert('Flight not saved', (e as Error).message); }
      }
      // Drop the location fix now. No state change follows, so this screen doesn't re-render
      // (with the draft gone it would redirect to check-in).
      clearDraft();
      router.replace('/');
    } catch (e) { setError((e as Error).message); setBusy(false); }
  }

  return (
    <Screen
      header={<>
        <IconBtn name="chev-left" label="Back" plain onPress={() => router.back()} />
        <View style={{ flex: 1 }} />
        <Chip title={`${where.airport_iata} ${where.terminal_code} · Zone ${zone.code}`} icon="pin" />
      </>}
      footer={<Btn title="Go live" onPress={goLive} busy={busy} disabled={!intents.length} />}>
      <Rise d={1} style={{ marginTop: 22 }}><Title parts="How long are you free?" /></Rise>
      <Rise d={1}><Small style={{ marginTop: 8 }}>Others see a rough range, never your boarding time.</Small></Rise>
      <Rise d={2} style={{ marginTop: 32, alignItems: 'center' }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end' }} accessibilityLabel={`${t.num.replace('~', 'About ')} ${t.unit === 'h' ? 'hours' : 'minutes'}`}>
          <SilverText style={{ fontFamily: font.monoMedium, fontSize: 84, lineHeight: 90, letterSpacing: -4 }}>{t.num}</SilverText>
          <SilverText style={{ fontFamily: font.monoMedium, fontSize: 30, lineHeight: 44, marginLeft: 8 }}>{t.unit}</SilverText>
        </View>
        <Label style={{ marginTop: 10 }}>free before you head to your gate</Label>
      </Rise>
      <Rise d={3} style={{ marginTop: 32, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <IconBtn name="minus" label="Fifteen minutes less" onPress={() => setMins((m) => clamp(m - STEP))} />
        <View accessibilityRole="adjustable" accessibilityLabel="Time free" accessibilityValue={{ min: MIN, max, now: mins }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={(e) => setMins((m) => clamp(m + (e.nativeEvent.actionName === 'increment' ? STEP : -STEP)))}
          onLayout={(e) => setWidth(Math.max(1, e.nativeEvent.layout.width))} {...pan.panHandlers}
          style={{ flex: 1, height: 44, justifyContent: 'center' }}>
          <View style={{ height: 6, borderRadius: 3, backgroundColor: C.line2, overflow: 'hidden' }}>
            <LinearGradient colors={SILVER} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: `${pct * 100}%`, height: 6 }} />
          </View>
          <View pointerEvents="none" style={{ position: 'absolute', left: `${pct * 100}%`, marginLeft: -15, width: 30, height: 30, borderRadius: 15, backgroundColor: '#fff',
            shadowColor: '#fff', shadowOpacity: 0.45, shadowRadius: 12, shadowOffset: { width: 0, height: 0 } }} />
        </View>
        <IconBtn name="plus" label="Fifteen minutes more" onPress={() => setMins((m) => clamp(m + STEP))} />
      </Rise>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 58, paddingTop: 4 }}>
        <Label style={{ fontFamily: font.mono }}>15 min</Label>
        <Label style={{ fontFamily: font.mono }}>{max < MAX ? (max < 60 ? `${max} min` : `${+(max / 60).toFixed(2)} h`) : '3 h'}</Label>
      </View>
      <Rise d={3} style={{ marginTop: 20, flexDirection: 'row', gap: 8 }}>
        {QUICK.filter((q) => q <= max).map((q) => (
          <Chip key={q} title={q < 60 ? `${q}m` : `${q / 60}h`} mono h={44} on={mins === q} onPress={() => setMins(q)}
            style={{ flex: 1, justifyContent: 'center', alignSelf: 'auto' }} />
        ))}
      </Rise>
      {/* Kit "Boarding around 15:10". Without a flight, the card shows when the free time ends instead. */}
      <Rise d={4}>
        <Glass rim r={20} style={{ marginTop: 18, flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, paddingHorizontal: 16 }}>
          <View style={{ width: 40, height: 40, borderRadius: 12, borderWidth: 1, borderStyle: 'dashed', borderColor: C.line3, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="lock" size={18} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: font.semibold, fontSize: 15, color: '#fff' }}>
              {boarding ? <>Boarding around <Mono style={{ fontSize: 15 }}>{hhmm(boarding.getTime())}</Mono></>
                : <>Free until about <Mono style={{ fontSize: 15 }}>{hhmm(openedAt + mins * 60_000)}</Mono></>}
            </Text>
            <Small style={{ marginTop: 2 }}>Only you see this</Small>
          </View>
        </Glass>
      </Rise>
      <Rise d={4} style={{ marginTop: 22 }}>
        <Label>Going live for</Label>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
          {visible.includes('dating') ? <Chip title="Dating" icon="like" h={36} on={intents.includes('dating')} onPress={() => flip('dating')} /> : null}
          {visible.includes('networking') ? <Chip title="Networking" icon="briefcase" h={36} on={intents.includes('networking')} onPress={() => flip('networking')} /> : null}
        </View>
      </Rise>
      {error ? <View style={{ marginTop: 16 }}><ErrorText>{error}</ErrorText></View> : null}
    </Screen>
  );
}

function hhmm(ms: number) {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

const minutesFromNow = (m: number) => new Date(Date.now() + m * 60_000);
