import { router } from 'expo-router';
import { Image } from 'expo-image';
import { Text, View } from 'react-native';

import { Body, Btn, C, font, Glass, Halo, Label, LiveDot, Mono, Rise, Screen, Title, Verified } from '@/ui/kit';
import { Flap } from '@/ui/tab-bar';

// Kit board "Welcome": a trip pass with one traveller on it, the headline, two buttons, the legal line.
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
      {/* One composed object instead of floating badges: a trip pass, the app's own artefact. */}
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Halo size={420} opacity={0.1} />
        <Rise d={1}>
          <Glass strong rim r={26} style={{ width: 300, shadowColor: '#000', shadowOpacity: 0.7, shadowRadius: 30, shadowOffset: { width: 0, height: 24 } }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, paddingBottom: 12 }}>
              <View style={{ gap: 2 }}>
                <Label>Trip pass</Label>
                <Text style={{ fontFamily: font.semibold, fontSize: 18, color: '#fff' }}>DEL T3 · Zone B</Text>
                <Label>after security</Label>
              </View>
              <View style={{ alignItems: 'flex-end', gap: 6 }}>
                <Label>Free for</Label>
                <Flap text="1:45" size={18} />
              </View>
            </View>
            {/* perforation, as on the tab bar's trip stub */}
            <View style={{ height: 1, marginHorizontal: 14, borderTopWidth: 1, borderStyle: 'dashed', borderColor: C.line2 }} />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 }}>
              <View style={{ width: 52, height: 52, borderRadius: 16, overflow: 'hidden', borderWidth: 1, borderColor: C.line3 }}>
                <Image source={require('../../../assets/images/welcome-ryan.jpg')} style={{ flex: 1 }} contentFit="cover" />
              </View>
              <View style={{ flex: 1, gap: 3 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={{ fontFamily: font.semibold, fontSize: 16, color: '#fff' }}>Ryan, 29</Text><Verified size={15} />
                </View>
                <Text style={{ fontFamily: font.regular, fontSize: 14, color: C.text1 }}>“Coffee before you board?”</Text>
              </View>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingBottom: 14 }}>
              <LiveDot /><Text style={{ fontFamily: font.medium, fontSize: 13, color: C.text2 }}><Mono style={{ fontSize: 13, color: C.text2 }}>9</Mono> travellers in your terminal now</Text>
            </View>
          </Glass>
        </Rise>
      </View>
      <Rise d={2} style={{ gap: 10, marginTop: 20 }}>
        <Title parts={['Your layover,\n', { silver: 'less lonely.' }]} style={{ fontSize: 36, lineHeight: 38, letterSpacing: -1.26 }} />
        <Body>Dating or networking with travellers in your terminal, right now.</Body>
      </Rise>
    </Screen>
  );
}
