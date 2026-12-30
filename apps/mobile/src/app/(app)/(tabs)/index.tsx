import { router } from 'expo-router';
import { ActivityIndicator, Text, View } from 'react-native';

import { useMe } from '@/lib/me';
import { useTabs } from '@/lib/tabs';
import { Here } from '@/ui/here';
import { Body, Btn, ErrorText, font, Rise, Scene, Screen, Title } from '@/ui/kit';
import { useTabSpace } from '@/ui/tab-bar';

// The Here tab: the discovery deck while you're live at an airport, otherwise a prompt to check in.
export default function Home() {
  const { me } = useMe();
  const tabSpace = useTabSpace();
  const { trip, error, busy, leftMs, end, hide } = useTabs();

  if (trip === undefined) return <Scene><View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color="#fff" /></View></Scene>;
  if (trip) return <Here trip={trip} leftMs={leftMs} onHide={hide} onEnd={end} busy={busy !== null} />;

  return (
    <Screen bottomSpace={tabSpace} header={<>
        <View style={{ width: 40 }} />
        <Text style={{ flex: 1, textAlign: 'center', fontFamily: font.semibold, fontSize: 16, color: '#fff', letterSpacing: -0.3 }}>hopover</Text>
        <View style={{ width: 40 }} />
      </>}
      footer={<Btn title="Check in at the airport" onPress={() => router.push('/check-in' as never)} />}>
      <Rise style={{ marginTop: 40 }}><Title parts={['Hi ', { silver: (me && me.has_account && me.first_name) || 'there' }]} /></Rise>
      <Rise d={1}><Body style={{ marginTop: 10 }}>When you’re inside the terminal, check in to see who else is there.</Body></Rise>
      {error ? <View style={{ marginTop: 16 }}><ErrorText>{error}</ErrorText></View> : null}
    </Screen>
  );
}
