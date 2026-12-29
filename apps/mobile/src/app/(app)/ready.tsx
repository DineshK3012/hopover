import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { profileOf, useMe } from '@/lib/me';
import { myPhotos } from '@/lib/onboarding';
import { Btn, C, Chip, font, Glass, Halo, Mono, Rise, Screen, Small, StepHeader, Title } from '@/ui/kit';

// Kit board "Profile-ready": the main photo, name and age, intents, and what's done.
export default function Ready() {
  const { me } = useMe();
  const [urls, setUrls] = useState<string[]>([]);
  const main = urls[0];
  const dating = profileOf(me, 'dating');
  const networking = profileOf(me, 'networking');
  useEffect(() => {
    myPhotos(dating ? 'dating' : 'networking').then((p) => setUrls(p.flatMap((x) => (x.url ? [x.url] : [])))).catch(() => undefined);
  }, [dating]);
  if (!me || !me.has_account) return null;

  const rows: { done: boolean; title: string; meta?: string }[] = [
    { done: (dating?.photos ?? networking?.photos ?? 0) > 0, title: 'Photos', meta: dating ? `${dating.photos} of 6` : `${networking?.photos ?? 0} of 3` },
    ...(dating ? [{ done: dating.prompts >= 2, title: 'Prompts', meta: `${dating.prompts} of 3` }] : []),
    { done: false, title: 'Selfie verified', meta: 'Later' },
    { done: !!networking?.role_title, title: 'Networking details', meta: networking?.role_title ? undefined : 'Optional' },
  ];

  return (
    <Screen scroll={false} header={<StepHeader step={9} label="Done" />}
      footer={<Btn title="Check in at the airport" onPress={() => router.replace('/check-in' as never)} />}>
      <Rise style={{ marginTop: 24 }}><Title parts={['You’re ', { silver: 'ready' }, `, ${me.first_name}`]} /></Rise>
      <Rise d={1} style={{ flex: 1, minHeight: 150, marginTop: 20, alignItems: 'center', justifyContent: 'center' }}>
        <Halo size={460} opacity={0.09} />
        <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: 28, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)', backgroundColor: C.glass1 }}>
          {main ? <Image source={{ uri: main }} style={{ flex: 1 }} contentFit="cover" contentPosition="top" /> : null}
          {urls.length > 1 ? (
            <View style={{ position: 'absolute', top: 12, right: 12, flexDirection: 'row', gap: 6 }}>
              {urls.slice(1, 3).map((u) => <Image key={u} source={{ uri: u }} style={{ width: 40, height: 52, borderRadius: 10, borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)' }} contentFit="cover" />)}
            </View>
          ) : null}
          <LinearGradient colors={['rgba(7,8,10,0)', 'rgba(7,8,10,0.55)', 'rgba(7,8,10,0.85)']} locations={[0, 0.45, 1]}
            style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: 18, paddingTop: 80 }}>
            <Text style={{ fontFamily: font.semibold, fontSize: 26, letterSpacing: -0.52, color: '#fff' }}>{me.first_name}, {me.age}</Text>
            {networking?.role_title ? <Small style={{ marginTop: 6, color: '#fff' }}>{networking.role_title}{networking.industry ? ` · ${networking.industry}` : ''}</Small> : null}
            <View style={{ flexDirection: 'row', gap: 6, marginTop: 12 }}>
              {dating ? <Chip title="Dating" icon="like" on /> : null}
              {networking ? <Chip title="Networking" icon="briefcase" on={!dating} /> : null}
            </View>
          </LinearGradient>
        </View>
      </Rise>
      <Rise d={3}>
        <Glass r={22} style={{ marginTop: 16, paddingVertical: 2, paddingHorizontal: 16 }}>
          {rows.map((r, i) => (
            <View key={r.title} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 46, borderTopWidth: i ? 1 : 0, borderTopColor: C.line1 }}>
              <View style={{ width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: r.done ? '#fff' : 'transparent',
                borderWidth: r.done ? 0 : 1.5, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.6)' }}>
                {r.done ? <Text style={{ color: '#000', fontSize: 13, fontFamily: font.semibold }}>✓</Text> : null}
              </View>
              <Text style={{ flex: 1, fontFamily: font.medium, fontSize: 15, color: '#fff' }}>{r.title}</Text>
              {r.meta ? <Mono style={{ fontSize: 13, color: C.text3 }}>{r.meta}</Mono> : null}
            </View>
          ))}
        </Glass>
      </Rise>
    </Screen>
  );
}
