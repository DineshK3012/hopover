import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import type { Intent } from '@/lib/api';
import { myPhotos } from '@/lib/onboarding';
import { Avatar, Body, Btn, Chip, Label, Rise, Scene, Title } from '@/ui/kit';

// Kit board "Match": both photos joined by a dashed arc, then straight into the new chat (HOP-063).
export default function Match() {
  const { match, name, photo, intent, zone } = useLocalSearchParams<{ match: string; name: string; photo?: string; intent: Intent; zone: string }>();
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
          <Btn title={`Say hi to ${name}`} icon="chat" onPress={() => router.replace({ pathname: '/chat/[id]' as never, params: { id: match } })} />
          <Btn title="Keep exploring" kind="ghost" onPress={() => router.replace('/')} />
        </Rise>
      </View>
    </Scene>
  );
}

function Face({ uri, label }: { uri?: string; label: string }) {
  return (
    <View style={{ alignItems: 'center', gap: 8 }}>
      <Avatar uri={uri} size={104} label={label} />
      <Label>{label}</Label>
    </View>
  );
}
