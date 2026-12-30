import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import type { Intent } from '@/lib/api';
import { myPhotos } from '@/lib/onboarding';
import { Body, Btn, C, Chip, Glass, Icon, Label, Note, Rise, Scene, Title } from '@/ui/kit';

// Kit board "Match": both photos joined by a dashed arc. Chat (HOP-070) and meetups come next, so for
// now the only way on is back to the deck.
export default function Match() {
  const { name, photo, intent, zone } = useLocalSearchParams<{ name: string; photo?: string; intent: Intent; zone: string }>();
  const [mine, setMine] = useState<string | undefined>();
  useEffect(() => { myPhotos(intent).then((p) => setMine(p[0]?.url)).catch(() => undefined); }, [intent]);
  const net = intent === 'networking';

  return (
    <Scene>
      <View style={{ flex: 1, paddingTop: 60, paddingHorizontal: 16, paddingBottom: 34 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end' }}>
          <Chip title={`${net ? 'Networking' : 'Dating'} · Zone ${zone}`} icon={net ? 'briefcase' : 'like'} />
        </View>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <Rise style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Face uri={mine} label="You" />
            <Svg width={56} height={30}><Path d="M2 20 Q 28 -6 54 20" stroke="rgba(255,255,255,0.6)" strokeWidth={1.5} strokeDasharray="3 4" fill="none" /></Svg>
            <Face uri={photo || undefined} label={name} />
          </Rise>
        </View>
        <Rise d={1} style={{ alignItems: 'center' }}>
          <Title parts={net ? ['You’re ', { silver: 'connected' }] : ['It’s a ', { silver: 'match' }]} size="display" />
          <Body style={{ marginTop: 8, textAlign: 'center' }}>You and {name} both said yes. {name} is in Zone {zone}.</Body>
        </Rise>
        <Rise d={2} style={{ marginTop: 20, gap: 10 }}>
          <Glass r={18} style={{ padding: 14 }}>
            <Note icon="chat">Chat opens in the next update. For now, the match is saved.</Note>
          </Glass>
          <Btn title="Keep exploring" onPress={() => router.replace('/')} />
        </Rise>
      </View>
    </Scene>
  );
}

function Face({ uri, label }: { uri?: string; label: string }) {
  return (
    <View style={{ alignItems: 'center', gap: 8 }}>
      <View style={{ width: 104, height: 104, borderRadius: 52, padding: 3, backgroundColor: 'rgba(255,255,255,0.85)' }}>
        {uri ? <Image source={{ uri }} style={{ flex: 1, borderRadius: 50 }} contentFit="cover" accessibilityLabel={`${label}’s photo`} />
          : <View style={{ flex: 1, borderRadius: 50, backgroundColor: C.glass2, alignItems: 'center', justifyContent: 'center' }}><Icon name="user" size={30} /></View>}
      </View>
      <Label>{label}</Label>
    </View>
  );
}
