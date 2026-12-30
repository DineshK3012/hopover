import { useLocalSearchParams } from 'expo-router';

import { leaveToChats } from '@/lib/routes';
import { Text, View } from 'react-native';

import { Body, Btn, C, font, Glass, Icon, Rise, Screen, Small, Title } from '@/ui/kit';

const STEPS = [
  ['Reviewed within 24 h', 'A person on our team reads it, urgent cases first'],
  ['Action taken', 'A warning, a suspension or removal'],
  ['You’re told', 'We’ll let you know, without naming anyone'],
] as const;

// Kit board "Report-sent" (FR-08.3).
export default function ReportSent() {
  const { name, blocked } = useLocalSearchParams<{ name: string; blocked?: string }>();
  return (
    <Screen footer={<Btn title="Back to chats" onPress={leaveToChats} />}>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 260 }}>
        <View style={{ width: 96, height: 96, borderRadius: 48, borderWidth: 1, borderColor: C.line2, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="check" size={28} color="#000" strokeWidth={2.2} />
          </View>
        </View>
      </View>
      <Rise><Title parts={['Thanks, we’re ', { silver: 'on it' }]} /></Rise>
      <Rise d={1}><Body style={{ marginTop: 8 }}>Your report about {name} reached our safety team. You did the right thing.</Body></Rise>
      <Rise d={2} style={{ marginTop: 18, gap: 14 }}>
        {STEPS.map(([t, s], i) => (
          <View key={t} style={{ flexDirection: 'row', gap: 12 }}>
            <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: i === 0 ? '#fff' : 'transparent', borderWidth: 1.5,
              borderColor: i === 0 ? '#fff' : C.line3, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontFamily: font.semibold, fontSize: 12, color: i === 0 ? '#000' : '#fff' }}>{i + 1}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: font.semibold, fontSize: 15, color: '#fff' }}>{t}</Text>
              <Small>{s}</Small>
            </View>
          </View>
        ))}
      </Rise>
      {blocked ? (
        <Rise d={3} style={{ marginTop: 18 }}>
          <Glass r={18} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 }}>
            <Icon name="block" size={18} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: font.semibold, fontSize: 15, color: '#fff' }}>{name} is blocked</Text>
              <Small>They can’t see you or message you</Small>
            </View>
          </Glass>
        </Rise>
      ) : null}
    </Screen>
  );
}
