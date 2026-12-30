import { router } from 'expo-router';
import { Text, View } from 'react-native';

import { useMe } from '@/lib/me';
import { openBlocked, openSafety } from '@/lib/routes';
import { supabase } from '@/lib/supabase';
import { useTabs } from '@/lib/tabs';
import { Btn, C, font, Glass, Icon, Label, Note, Rise, Screen, Small, Title } from '@/ui/kit';
import { useTabSpace } from '@/ui/tab-bar';
import { hmm } from '@/ui/trip-bits';

// A first "You" tab: who you are, your trip and sign out. Editing the profile (HOP-030) comes later.
export default function You() {
  const { me } = useMe();
  const tabSpace = useTabSpace();
  const { trip, leftMs } = useTabs();
  const name = me && me.has_account ? me.first_name : '';
  const profiles = me && me.has_account ? me.profiles : [];

  return (
    <Screen bottomSpace={tabSpace}>
      <Rise style={{ marginTop: 20 }}><Title parts={['You, ', { silver: name || 'traveller' }]} /></Rise>
      <Rise d={1} style={{ marginTop: 18, gap: 10 }}>
        {profiles.map((p) => (
          <Glass key={p.intent} r={20} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 }}>
            <View style={{ width: 40, height: 40, borderRadius: 14, backgroundColor: C.glass2, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name={p.intent === 'networking' ? 'briefcase' : 'like'} size={18} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: font.semibold, fontSize: 16, color: '#fff' }}>{p.intent === 'networking' ? 'Networking' : 'Dating'}</Text>
              <Small>{p.photos} photo{p.photos === 1 ? '' : 's'} · {p.prompts} prompt{p.prompts === 1 ? '' : 's'}{p.role_title ? ` · ${p.role_title}` : ''}</Small>
            </View>
          </Glass>
        ))}
      </Rise>
      <Rise d={2} style={{ marginTop: 18, gap: 10 }}>
        <Label>This trip</Label>
        {trip ? <Btn title={`Trip pass · ${hmm(leftMs)} left`} icon="ticket" kind="glass" onPress={() => router.push('/trip' as never)} />
          : <Btn title="Check in at the airport" icon="plane" kind="glass" onPress={() => router.push('/check-in' as never)} />}
      </Rise>
      <Rise d={3} style={{ marginTop: 18, gap: 10 }}>
        <Label>Safety</Label>
        <Btn title="Safety centre" icon="shield-check" kind="glass" onPress={openSafety} />
        <Btn title="Blocked people" icon="block" kind="glass" onPress={openBlocked} />
        <Btn title="Your reports" icon="flag" kind="glass" onPress={() => router.push('/my-reports' as never)} />
      </Rise>
      <Rise d={4} style={{ marginTop: 22 }}>
        <Note icon="info">Editing your profile and settings come in a later update.</Note>
      </Rise>
      <View style={{ flex: 1 }} />
      <Btn title="Sign out" kind="ghost" onPress={() => supabase.auth.signOut()} style={{ marginTop: 24 }} />
    </Screen>
  );
}
