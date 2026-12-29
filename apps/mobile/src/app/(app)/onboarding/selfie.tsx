import { router } from 'expo-router';
import { View } from 'react-native';

import { stepOf } from '@/lib/flow';
import { Body, Btn, C, Glass, Halo, Icon, Rise, Screen, Small, StepHeader, Title, Verified } from '@/ui/kit';

// Step 7 · kit board "Selfie-verify". The liveness check needs the vendor (HOP-028), so this test build
// explains the step and lets people carry on; the badge stays off until the check exists.
export default function SelfieStep() {
  return (
    <Screen header={<StepHeader step={stepOf('selfie')} onBack={router.canGoBack() ? () => router.back() : undefined} />}
      footer={<>
        <Btn title="Start check" disabled label="Start check, not available in this test build" />
        <Btn title="Do this later" kind="ghost" onPress={() => router.replace('/onboarding/location' as never)} />
      </>}>
      <Rise style={{ marginTop: 40 }}><Title parts="Quick selfie check" /></Rise>
      <Rise d={1}><Body style={{ marginTop: 10 }}>Proves you’re you. Takes about 10 seconds.</Body></Rise>
      <View style={{ flex: 1, minHeight: 280, alignItems: 'center', justifyContent: 'center', paddingVertical: 28 }}>
        <Rise d={2} style={{ alignItems: 'center', justifyContent: 'center' }}>
          <Halo size={420} opacity={0.1} />
          <View style={{ width: 216, height: 270, borderRadius: 135, borderWidth: 3, borderColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ position: 'absolute', top: -3, left: -3, right: -3, bottom: -3, borderRadius: 140, borderWidth: 3, borderColor: '#fff', borderRightColor: 'transparent', borderBottomColor: 'transparent', opacity: 0.9 }} />
            <View style={{ width: 196, height: 250, borderRadius: 125, borderWidth: 1, borderColor: C.line3, backgroundColor: C.glass1, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="user" size={64} color={C.text3} strokeWidth={1.2} />
            </View>
          </View>
        </Rise>
      </View>
      <Rise d={3} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
        <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}><Icon name="arrow-left" size={18} color="#000" /></View>
        <Body style={{ color: '#fff', fontSize: 16 }}>Turn your head slowly to the left</Body>
      </Rise>
      <Rise d={4}>
        <Glass r={16} style={{ flexDirection: 'row', gap: 12, alignItems: 'center', marginTop: 20, paddingVertical: 14, paddingHorizontal: 16 }}>
          <Verified size={28} />
          <Small style={{ flex: 1 }}>The selfie check isn’t switched on in this test build yet. You can do it later from your profile.</Small>
        </Glass>
      </Rise>
    </Screen>
  );
}
