import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { dial, numbersFor } from '@/lib/emergency';
import { nextMeetup, type Meetup } from '@/lib/meetups';
import { deskName, helpDesk, type HelpDesk } from '@/lib/safety';
import { HoldToCall } from '@/ui/hold-to-call';
import { ActionRow, BackHeader, Mono, Scene, Small } from '@/ui/kit';
import { ShareSheet } from '@/ui/share-sheet';

// Kit board "Emergency" (FR-08.5). The number works with no network; the help desk is the last one seen
// on this phone when there's no signal. Live location sharing comes with the native build (see the plan).
const CARD = { paddingHorizontal: 14, borderRadius: 20, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.6)', backgroundColor: 'rgba(0,0,0,0.4)' };

export default function Emergency() {
  const [desk, setDesk] = useState<HelpDesk | null>(null);
  const [meetup, setMeetup] = useState<Meetup | null>(null);
  const [sharing, setSharing] = useState(false);
  useEffect(() => {
    helpDesk().then(setDesk).catch(() => undefined);
    nextMeetup().then(setMeetup).catch(() => undefined);
  }, []);
  const nums = numbersFor(desk?.country, desk?.emergency_number);

  return (
    <Scene>
      <SafeAreaView style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16, height: 44, paddingHorizontal: 20, marginTop: 6 }}>
          <BackHeader onBack={() => router.back()} title="Emergency" />
        </View>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 22, paddingHorizontal: 32 }}>
          <HoldToCall number={nums.emergency} />
          <Small style={{ textAlign: 'center' }}>{nums.who}</Small>
        </View>
        <View style={{ paddingHorizontal: 16, paddingBottom: 12, gap: 10 }}>
          {meetup ? <ActionRow style={CARD} icon="share" title="Share my meetup" sub={`${meetup.venue.name} with ${meetup.other.first_name}, until it ends`}
            onPress={() => setSharing(true)} /> : null}
          {desk ? (
            <ActionRow style={CARD} icon="shield" title={deskName(desk)} sub={`Zone ${desk.zone_code} · ${desk.landmark}`}
              right={<Mono style={{ fontSize: 13 }}>{desk.walk_min} min</Mono>} onPress={desk.phone ? () => dial(desk.phone!) : undefined} />
          ) : <ActionRow style={CARD} icon="shield" title="Airport staff" sub="Any staff member or security officer can call airport police for you." />}
        </View>
      </SafeAreaView>
      {meetup ? <ShareSheet visible={sharing} meetup={meetup} onClose={() => setSharing(false)} /> : null}
    </Scene>
  );
}
