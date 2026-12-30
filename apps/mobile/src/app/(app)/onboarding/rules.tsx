import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { stepOf } from '@/lib/flow';
import { useMe } from '@/lib/me';
import { acceptHouseRules } from '@/lib/onboarding';
import { HOUSE_RULES_VERSION, RuleRows } from '@/ui/house-rules';
import { Body, Btn, C, Checkbox, ErrorText, font, Glass, Label, Rise, Screen, StepHeader, Title, useBack } from '@/ui/kit';

// Step 9 · kit board "House-rules". Agreeing makes the account live; the layout then opens "You're ready".
export default function RulesStep() {
  const back = useBack();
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
    <Screen header={<StepHeader step={stepOf('rules')} onBack={back} />}
      footer={<Btn title="I agree" onPress={agree} busy={busy} disabled={!agreed} />}>
      <Rise style={{ marginTop: 32 }}><Title parts={['Before you ', 'check in']} /></Rise>
      <Rise d={1}><Body style={{ marginTop: 10 }}>Four things everyone on Hopover agrees to.</Body></Rise>
      <View style={{ marginTop: 20 }}><RuleRows /></View>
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
