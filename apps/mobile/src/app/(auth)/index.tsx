import { router } from 'expo-router';
import { Image } from 'expo-image';
import { Text, View } from 'react-native';

import { Body, Btn, C, font, Glass, Halo, Label, LiveDot, Mono, Rise, Screen, Title, Verified } from '@/ui/kit';

// Kit board "Welcome": photo card with floating chips, headline, two buttons, legal line.
export default function Welcome() {
  return (
    <Screen scroll={false}
      header={<View style={{ flex: 1, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8 }}>
        <View style={{ width: 22, height: 22, borderRadius: 7, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontFamily: font.semibold, fontSize: 14, color: '#000' }}>h</Text>
        </View>
        <Text style={{ fontFamily: font.semibold, fontSize: 16, letterSpacing: -0.3, color: '#fff' }}>hopover</Text>
      </View>}
      footer={<>
        <Btn title="Create account" onPress={() => router.push('/sign-in')} />
        <Btn title="I have an account" kind="glass" onPress={() => router.push('/sign-in')} />
        <Label style={{ textAlign: 'center', marginTop: 10, lineHeight: 20 }}>
          18+ only. By continuing you agree to our <Text style={{ color: C.text1, textDecorationLine: 'underline' }}>Terms</Text> and <Text style={{ color: C.text1, textDecorationLine: 'underline' }}>Privacy Policy</Text>.
        </Label>
      </>}>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Halo size={420} opacity={0.1} />
        <View style={{ width: 350, height: 354 }}>
          <Rise d={1} style={{ position: 'absolute', left: 80, top: 14, transform: [{ rotate: '-5deg' }] }}>
            <View style={{ width: 190, height: 250, borderRadius: 26, overflow: 'hidden', borderWidth: 1, borderColor: C.line3, shadowColor: '#000', shadowOpacity: 0.7, shadowRadius: 30, shadowOffset: { width: 0, height: 30 } }}>
              <Image source={require('../../../assets/images/welcome-ryan.jpg')} style={{ flex: 1 }} contentFit="cover" />
              <Glass strong r={18} style={{ position: 'absolute', left: 8, right: 8, bottom: 8, padding: 10, paddingHorizontal: 12 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={{ fontFamily: font.semibold, fontSize: 16, color: '#fff' }}>Ryan, 29</Text><Verified size={16} />
                </View>
                <Text style={{ marginTop: 6, fontFamily: font.medium, fontSize: 12, color: C.text2 }}><Mono style={{ fontSize: 12, color: C.text2 }}>~45 min</Mono> free · Zone B</Text>
              </Glass>
            </View>
          </Rise>
          <Rise d={3} style={{ position: 'absolute', right: 0, top: 40, transform: [{ rotate: '4deg' }] }}>
            <Glass r={20} style={{ width: 140, paddingVertical: 11, paddingHorizontal: 14, borderBottomLeftRadius: 6 }}>
              <Text style={{ fontFamily: font.regular, fontSize: 14, lineHeight: 19, color: '#fff' }}>Coffee before you board?</Text>
            </Glass>
          </Rise>
          <Rise d={5} style={{ position: 'absolute', left: 2, top: 118, transform: [{ rotate: '-3deg' }] }}>
            <Glass strong r={999} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, height: 34, paddingHorizontal: 12 }}>
              <LiveDot /><Text style={{ fontFamily: font.medium, fontSize: 13, color: '#fff' }}>9 here now</Text>
            </Glass>
          </Rise>
          <Rise d={4} style={{ position: 'absolute', right: 8, bottom: 6, transform: [{ rotate: '2deg' }] }}>
            <Glass strong rim r={22} style={{ width: 232, paddingVertical: 11, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Verified size={26} />
              <View><Text style={{ fontFamily: font.semibold, fontSize: 14, color: '#fff' }}>Verified at Delhi T3</Text><Label>Zone B, after security</Label></View>
            </Glass>
          </Rise>
        </View>
      </View>
      <Rise d={2} style={{ gap: 10, marginTop: 20 }}>
        <Title parts={['Your layover,\n', { silver: 'less lonely.' }]} style={{ fontSize: 36, lineHeight: 38, letterSpacing: -1.26 }} />
        <Body>Dating or networking with travellers in your terminal, right now.</Body>
      </Rise>
    </Screen>
  );
}
