import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, ScrollView, Text, View } from 'react-native';

import { openSafety } from '@/lib/routes';
import { ActionRow, BackHeader, C, Chip, font, Glass, GlassList, Icon, Label, Note, Rise, Screen, Title } from '@/ui/kit';

type Topic = 'account' | 'safety' | 'matching' | 'checkin' | 'privacy';
const TOPICS: { value: Topic; label: string }[] = [
  { value: 'account', label: 'Account' }, { value: 'safety', label: 'Safety' }, { value: 'matching', label: 'Matching' },
  { value: 'checkin', label: 'Check-in' }, { value: 'privacy', label: 'Privacy' },
];
const QA: Record<Topic, [string, string][]> = {
  account: [
    ['Can I use Dating and Networking together?', 'Yes. Each has its own profile, and you choose which are live on every trip.'],
    ['How do I take a break?', 'Settings → Delete account → Pause my account. Your profiles go hidden and your matches stay.'],
    ['How do I delete my account?', 'Settings → Delete account. It closes at once and your data is erased within 30 days.'],
  ],
  safety: [
    ['What if I feel unsafe at a meetup?', 'Open Emergency from any chat’s safety menu or the Safety centre. Hold the button to call 112.'],
    ['What happens when I report someone?', 'Our safety team looks at it. Very serious reports hide the person straight away while we check.'],
  ],
  matching: [
    ['Why do I only see a few people?', 'Only verified travellers in your terminal, on your side of security, with time left show up.'],
    ['How long does a match last?', 'Your chat stays open while you’re both at the airport. After that it’s kept, read-only.'],
  ],
  checkin: [
    ['How does check-in know I’m airside?', 'We match your location to the terminal once, then forget the exact spot.'],
    ['What happens when my trip ends?', 'You leave the deck. Matches and chats stay, and you can check in again next trip.'],
  ],
  privacy: [
    ['Why can’t others see my gate or flight?', 'For your safety. Others only see your zone, like “Zone B · after security”, and a time range such as “~45 min free”.'],
    ['Who sees my photos?', 'Only travellers who can see you in the deck, and the people you match.'],
  ],
};
const SUPPORT = process.env.EXPO_PUBLIC_SUPPORT_EMAIL;

// Kit board "Help-centre" (HOP-114 part). The formal grievance contact comes with the legal pages.
export default function Help() {
  const [topic, setTopic] = useState<Topic>('account');
  const [open, setOpen] = useState<number | null>(0);
  return (
    <Screen header={<BackHeader onBack={() => router.back()} title="Help centre" />}>
      <Rise style={{ marginTop: 16 }}><Title parts={['How can we ', 'help?']} /></Rise>
      <Rise d={1} style={{ marginTop: 16 }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="tablist" accessibilityLabel="Topic"
          style={{ marginHorizontal: -20 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}>
          {TOPICS.map((t) => <Chip key={t.value} title={t.label} h={40} on={topic === t.value} onPress={() => { setTopic(t.value); setOpen(0); }} />)}
        </ScrollView>
      </Rise>
      <Rise d={2} style={{ marginTop: 18, gap: 10 }}>
        <Label>Common questions</Label>
        {QA[topic].map(([q, a], i) => (
          <Pressable key={q} accessibilityRole="button" accessibilityState={{ expanded: open === i }} onPress={() => setOpen(open === i ? null : i)}>
            <Glass r={18} style={{ padding: 16, gap: 8 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Text style={{ flex: 1, fontFamily: font.semibold, fontSize: 16, color: '#fff' }}>{q}</Text>
                <Icon name={open === i ? 'minus' : 'plus'} size={18} color={C.text2} />
              </View>
              {open === i ? <Text style={{ fontFamily: font.regular, fontSize: 15, lineHeight: 21, color: C.text1 }}>{a}</Text> : null}
            </Glass>
          </Pressable>
        ))}
      </Rise>
      <Rise d={3} style={{ marginTop: 22 }}>
        <GlassList>
          <ActionRow icon="shield-check" title="Safety centre" sub="Tips, Hide me, emergency" onPress={openSafety} />
          {SUPPORT ? <ActionRow icon="mail" title="Contact support" sub={SUPPORT} onPress={() => void Linking.openURL(`mailto:${SUPPORT}`)} /> : null}
        </GlassList>
        {SUPPORT ? null : <Note icon="info" style={{ marginTop: 12 }}>A support email comes with the launch.</Note>}
      </Rise>
    </Screen>
  );
}
