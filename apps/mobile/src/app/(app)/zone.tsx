import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

import type { Zone } from '@/lib/api';
import { getDraft, setDraft } from '@/lib/checkin-draft';
import { Body, Btn, C, font, Glass, Icon, IconBtn, Label, LiveDot, Rise, Screen, Seg, Small, Title, Verified } from '@/ui/kit';

// Kit board "Checkin-zone": security side, then the zone grid.
export default function ZonePick() {
  const where = getDraft().where;
  const zones = where?.zones ?? [];
  const hasAirside = zones.some((z) => z.side === 'airside');
  const [side, setSide] = useState<'landside' | 'airside'>(hasAirside ? 'airside' : 'landside');
  const shown = zones.filter((z) => z.side === side);
  const [zoneId, setZoneId] = useState<string | null>(shown.length === 1 ? shown[0]!.id : null);
  const zone = zones.find((z) => z.id === zoneId);

  if (!where) return <Redirect href={'/check-in' as never} />;

  return (
    <Screen
      header={<>
        <IconBtn name="chev-left" label="Back" plain onPress={() => router.back()} />
        <Glass strong rim r={999} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, paddingLeft: 8, paddingRight: 14 }}>
          <Verified size={28} />
          <Text style={{ fontFamily: font.semibold, fontSize: 14, color: '#fff' }}>Location verified</Text>
          <Label style={{ marginLeft: 'auto' }}>{where.is_test ? 'Test airport' : where.airport_name}</Label>
        </Glass>
      </>}
      footer={<Btn title={zone ? `Confirm Zone ${zone.code}` : 'Pick your zone'} iconRight={zone ? 'arrow-right' : undefined} disabled={!zone}
        onPress={() => { if (zone) { setDraft({ zone }); router.push('/time' as never); } }} />}>
      <Rise d={1} style={{ marginTop: 24 }}><Title parts={['Where are ', { silver: 'you' }, '?']} /></Rise>
      <Rise d={1}><Small style={{ marginTop: 8 }}>People only ever see your zone, never your gate.</Small></Rise>
      <Rise d={2}>
        <Glass rim r={22} style={{ marginTop: 20, padding: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 2, paddingBottom: 12 }}>
            <Glass r={12} style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}><Icon name="plane" size={18} /></Glass>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: font.semibold, fontSize: 16, color: '#fff' }}>{where.terminal_name}</Text>
              <Label style={{ marginTop: 3 }}>{where.airport_name} · {where.airport_iata}</Label>
            </View>
          </View>
          <Seg label="Security" value={side} onChange={(v) => { setSide(v); setZoneId(null); }}
            options={[{ value: 'landside', label: 'Before security' }, { value: 'airside', label: 'After security' }]} />
        </Glass>
      </Rise>
      <Rise d={3}>
        <Glass r={22} style={{ marginTop: 14, padding: 14, paddingBottom: 16 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <Label>Pick your zone · tap to change</Label>
            <Label style={{ fontFamily: font.mono }}>{where.terminal_code} · {side === 'airside' ? 'airside' : 'landside'}</Label>
          </View>
          {shown.length ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
              {shown.map((z) => <ZoneTile key={z.id} z={z} on={z.id === zoneId} onPress={() => setZoneId(z.id)} />)}
            </View>
          ) : <Body style={{ paddingVertical: 24, textAlign: 'center' }}>Hopover works after security for now. Check in once you’re through.</Body>}
        </Glass>
      </Rise>
    </Screen>
  );
}

function ZoneTile({ z, on, onPress }: { z: Zone; on: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`Zone ${z.code}, ${z.label}, ${z.pax_area}`} onPress={onPress}
      style={({ pressed }) => [{ width: '47%', minHeight: 132, borderRadius: 18, overflow: 'hidden', padding: 14, justifyContent: 'space-between',
        backgroundColor: 'rgba(12,13,15,0.86)', borderWidth: 1, borderColor: on ? '#fff' : C.line2,
        shadowColor: '#fff', shadowOpacity: on ? 0.35 : 0, shadowRadius: 16, shadowOffset: { width: 0, height: 0 } }, pressed && { transform: [{ scale: 0.97 }] }]}>
      {on ? <LinearGradient pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} colors={['rgba(255,255,255,0.16)', 'rgba(255,255,255,0.04)']} /> : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text style={{ fontFamily: font.semibold, fontSize: 17, color: '#fff' }}>Zone {z.code}</Text>
        {on ? <LiveDot /> : null}
      </View>
      <View>
        <Label style={{ color: on ? C.text2 : C.text3 }}>{on ? 'You’re here · ' : ''}{z.label}</Label>
        <Label style={{ marginTop: 3, fontFamily: font.regular }}>{z.pax_area === 'international' ? 'International' : 'Domestic'}</Label>
      </View>
    </Pressable>
  );
}
