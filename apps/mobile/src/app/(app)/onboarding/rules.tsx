import { useState } from 'react';
import { Text, View } from 'react-native';

import { stepNumber } from '@/lib/flow';
import { useMe } from '@/lib/me';
import { acceptHouseRules } from '@/lib/onboarding';
import { Body, Button, C, Card, ErrorText, H1, Screen, StepBar } from '@/ui/hop';

export const HOUSE_RULES_VERSION = 1;
const RULES = [
  ['Be kind and respectful', 'Treat every traveller the way you’d want to be treated.'],
  ['Meet in public places only', 'Cafés and lounges inside the terminal, where others are around.'],
  ['Respect “no”', 'An unmatch is final. Don’t try to reach them another way.'],
  ['Report anything off', 'It takes two taps, it stays private and we act fast.'],
] as const;

// Step 7 · House rules. Accepting them makes the account live (the layout guard then opens the app).
export default function RulesStep() {
  const { refresh } = useMe();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function agree() {
    setBusy(true);
    setError(null);
    try { await acceptHouseRules(HOUSE_RULES_VERSION); await refresh(); } catch (e) { setError((e as Error).message); }
    setBusy(false);
  }

  return (
    <Screen scroll top={<StepBar {...stepNumber('rules')} />} footer={<Button title="I agree" onPress={agree} busy={busy} />}>
      <H1>Before you check in</H1>
      <Body>Four things everyone on Hopover agrees to.</Body>
      <Card style={{ gap: 16 }}>
        {RULES.map(([title, text], i) => (
          <View key={title} style={{ flexDirection: 'row', gap: 12 }}>
            <Text style={{ color: C.text3, fontSize: 15, fontVariant: ['tabular-nums'], width: 18 }}>{i + 1}</Text>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ color: C.text, fontSize: 16, fontWeight: '600' }}>{title}</Text>
              <Body style={{ fontSize: 14, lineHeight: 20 }}>{text}</Body>
            </View>
          </View>
        ))}
      </Card>
      <Body style={{ fontSize: 13 }}>Breaking them can get content removed or the account suspended or closed. We remind everyone of the rules every three months.</Body>
      {error ? <ErrorText>{error}</ErrorText> : null}
    </Screen>
  );
}
