import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import { useMe } from '@/lib/me';
import { useTabs } from '@/lib/tabs';
import { Here } from '@/ui/here';
import { RulesReminder } from '@/ui/house-rules';
import { Body, Btn, C, ErrorText, font, Logo, Rise, Scene, Screen, Title } from '@/ui/kit';
import { useTabSpace } from '@/ui/tab-bar';

const STEPS = [
  ['Check in after security', 'We check once that you’re inside the terminal. Your exact position is never stored.'],
  ['Pick your zone and free time', 'Others see only your zone, like “near gate 20”, and roughly how long you’re free.'],
  ['See who’s here now', 'Only travellers in your terminal right now, and you disappear when your time is up.'],
] as const;

// The Here tab: the discovery deck while you're live at an airport, otherwise how it works and a check-in button.
export default function Home() {
  const { me } = useMe();
  const tabSpace = useTabSpace();
  const { trip, error, busy, leftMs, end, hide, reload } = useTabs();
  // Closing the reminder without "Got it" puts it off until the app opens again; after it, the server
  // has it recorded and the next load of `me` agrees, so hiding it here is enough either way.
  const [later, setLater] = useState(false);
  const hideReminder = () => setLater(true);
  const reminder = <RulesReminder visible={!!me && me.has_account && me.rules_due && !later} onClose={hideReminder} onAcked={hideReminder} />;

  if (trip === undefined) return <Scene><View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color="#fff" /></View></Scene>;
  if (trip) return <>{reminder}<Here trip={trip} leftMs={leftMs} onHide={hide} onEnd={end} onReload={reload} busy={busy !== null} /></>;

  return (
    <Screen bottomSpace={tabSpace} header={<View style={{ flex: 1, alignItems: 'center' }}><Logo size={22} /></View>}
      footer={<Btn title="Check in at the airport" onPress={() => router.push('/check-in' as never)} />}>
      {reminder}
      <Rise style={{ marginTop: 32 }}><Title parts={['Hi ', (me && me.has_account && me.first_name) || 'there']} /></Rise>
      <Rise d={1}><Body style={{ marginTop: 10 }}>When you’re inside the terminal, check in to see who else is there.</Body></Rise>
      <View style={{ marginTop: 28 }}>
        {STEPS.map(([title, text], i) => (
          <Rise key={title} d={2 + i}>
            <View style={{ flexDirection: 'row', gap: 14, paddingVertical: 14, borderTopWidth: i ? 1 : 0, borderTopColor: C.line1 }}>
              <Text style={{ width: 22, fontFamily: font.mono, fontSize: 13, color: C.text3, marginTop: 2 }}>{i + 1}</Text>
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: font.semibold, fontSize: 16, color: '#fff', letterSpacing: -0.16 }}>{title}</Text>
                <Body style={{ marginTop: 2, fontSize: 14 }}>{text}</Body>
              </View>
            </View>
          </Rise>
        ))}
      </View>
      {error ? <View style={{ marginTop: 16 }}><ErrorText>{error}</ErrorText></View> : null}
    </Screen>
  );
}
