import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { stepOf } from '@/lib/flow';
import { useMe } from '@/lib/me';
import { acceptHouseRules } from '@/lib/onboarding';
import { Body, Btn, C, Checkbox, ErrorText, font, Glass, Icon, Label, Rise, Screen, Small, StepHeader, Title, type IconName } from '@/ui/kit';

export const HOUSE_RULES_VERSION = 1;
const RULES: [IconName, string, string][] = [
  ['like', 'Be kind and respectful', 'Treat every traveller the way you’d want to be treated.'],
  ['coffee', 'Meet in public places only', 'Cafés and lounges inside the terminal, where others are around.'],
  ['block', 'Respect “no”', 'An unmatch is final. Don’t try to reach them another way.'],
  ['flag', 'Report anything off', 'It takes two taps, it stays private and we act fast.'],
];

// Step 9 · kit board "House-rules". Agreeing makes the account live; the layout then opens "You're ready".
export default function RulesStep() {
  const { refresh } = useMe();
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function agree() {
    setBusy(true);
    setError(null);
    try { await acceptHouseRules(HOUSE_RULES_VERSION); await refresh(); } catch (e) { setError((e as Error).message); }
    setBusy(false);
  }

  return (
    <Screen header={<StepHeader step={stepOf('rules')} onBack={router.canGoBack() ? () => router.back() : undefined} />}
      footer={<Btn title="I agree" onPress={agree} busy={busy} disabled={!agreed} />}>
      <Rise style={{ marginTop: 32 }}><Title parts={['Before you ', { silver: 'check in' }]} /></Rise>
      <Rise d={1}><Body style={{ marginTop: 10 }}>Four things everyone on Hopover agrees to.</Body></Rise>
      <View style={{ marginTop: 20 }}>
        {RULES.map(([icon, title, text], i) => (
          <Rise key={title} d={1 + i}>
            <View style={{ flexDirection: 'row', gap: 14, alignItems: 'flex-start', paddingVertical: 14, borderTopWidth: i ? 1 : 0, borderTopColor: C.line1 }}>
              <View style={{ width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: C.glass2, borderWidth: 1, borderColor: C.line2 }}>
                <Icon name={icon} size={20} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: font.semibold, fontSize: 16, color: '#fff', letterSpacing: -0.16 }}>{title}</Text>
                <Small style={{ marginTop: 2 }}>{text}</Small>
              </View>
            </View>
          </Rise>
        ))}
      </View>
      <Rise d={5}>
        <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: agreed }} onPress={() => setAgreed(!agreed)} style={{ marginTop: 16 }}>
          <Glass r={16} style={[{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 56, paddingHorizontal: 16 }, agreed && { borderColor: C.line3 }]}>
            <Checkbox on={agreed} />
            <Text style={{ fontFamily: font.medium, fontSize: 15, color: '#fff' }}>I agree to the house rules</Text>
          </Glass>
        </Pressable>
      </Rise>
      <Rise d={5}><Label style={{ marginTop: 14, fontFamily: font.regular, lineHeight: 19 }}>Breaking them can get content removed or the account suspended or closed. We remind everyone every three months.</Label></Rise>
      {error ? <View style={{ marginTop: 16 }}><ErrorText>{error}</ErrorText></View> : null}
    </Screen>
  );
}
