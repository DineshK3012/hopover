import { Text, View } from 'react-native';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';

import { supabase } from '@/lib/supabase';
import { Body, Btn, C, font, Icon, Rise, Screen, SilverText, Small, Title } from '@/ui/kit';

// Kit board "Age-blocked".
export default function AgeBlocked() {
  return (
    <Screen scroll={false} header={<View />} footer={<Btn title="Close" kind="glass" onPress={() => supabase.auth.signOut()} />}>
      <Rise style={{ flex: 1, minHeight: 0, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: 220, height: 220, alignItems: 'center', justifyContent: 'center' }} accessibilityElementsHidden>
          <Svg width={220} height={220} style={{ position: 'absolute' }}>
            <Defs><RadialGradient id="g" cx="50%" cy="50%" r="50%"><Stop offset="0" stopColor="#fff" stopOpacity={0.12} /><Stop offset="1" stopColor="#fff" stopOpacity={0} /></RadialGradient></Defs>
            <Circle cx={110} cy={110} r={109} stroke={C.line1} fill="none" />
            <Circle cx={110} cy={110} r={74} stroke={C.line2} fill="none" />
            <Circle cx={110} cy={110} r={39} stroke={C.line3} fill="url(#g)" />
          </Svg>
          <SilverText style={{ fontFamily: font.monoMedium, fontSize: 44, letterSpacing: -1.8 }}>18+</SilverText>
        </View>
      </Rise>
      <Rise d={1} style={{ marginTop: 24 }}><Title parts="Hopover is for adults only" /></Rise>
      <Rise d={2}><Body style={{ marginTop: 10 }}>You need to be 18 or older to use it. We’ve closed this sign-up, and it can’t be reopened with a different birthday. We’ll be here when you’re older.</Body></Rise>
      <Rise d={3}>
        <View style={{ flexDirection: 'row', gap: 12, marginTop: 20, padding: 16, borderRadius: 22, borderWidth: 1.5, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.6)' }}>
          <Icon name="alert-circle" size={20} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: font.semibold, fontSize: 15, color: '#fff' }}>If you’re 18+ and this is a mistake</Text>
            <Small style={{ marginTop: 4 }}>Write to <Text style={{ color: '#fff', textDecorationLine: 'underline' }}>help@hopover.example</Text> and we’ll check by hand.</Small>
          </View>
        </View>
      </Rise>
    </Screen>
  );
}
