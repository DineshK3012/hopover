import { useState } from 'react';
import { Modal, Text, View } from 'react-native';

import { ackRulesReminder } from '@/lib/api';

import { Btn, C, ErrorText, font, Icon, Rise, SheetFrame, Small, type IconName } from './kit';

export const HOUSE_RULES_VERSION = 1;
const RULES: [IconName, string, string][] = [
  ['like', 'Be kind and respectful', 'Treat every traveller the way you’d want to be treated.'],
  ['coffee', 'Meet in public places only', 'Cafés and lounges inside the terminal, where others are around.'],
  ['block', 'Respect “no”', 'An unmatch is final. Don’t try to reach them another way.'],
  ['flag', 'Report anything off', 'It takes two taps, it stays private and we act fast.'],
];

/** The four house rules, one row each (sign-up step 9 and the three-monthly reminder). */
export function RuleRows({ compact }: { compact?: boolean }) {
  return (
    <View>
      {RULES.map(([icon, title, text], i) => (
        <Rise key={title} d={1 + i}>
          <View style={{ flexDirection: 'row', gap: 14, alignItems: 'flex-start', paddingVertical: compact ? 10 : 14, borderTopWidth: i ? 1 : 0, borderTopColor: C.line1 }}>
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
  );
}

/**
 * Kit board "Rules-reminder" (HOP-097): every three months, a short sheet with the house rules.
 * "Got it" records it; closing the sheet without it shows it again next time. Never blocks safety tools.
 */
export function RulesReminder({ visible, onClose, onAcked }: { visible: boolean; onClose: () => void; onAcked: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function ack() {
    setBusy(true); setError(null);
    try { await ackRulesReminder(); onAcked(); } catch (e) { setError((e as Error).message); }
    setBusy(false);
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <SheetFrame onClose={onClose}>
        <View>
          <Text accessibilityRole="header" style={{ fontFamily: font.semibold, fontSize: 20, color: '#fff' }}>A quick reminder</Text>
          <Small style={{ marginTop: 2 }}>The house rules everyone on Hopover agreed to. We show them every three months.</Small>
        </View>
        <RuleRows compact />
        {error ? <ErrorText>{error}</ErrorText> : null}
        <Btn title="Got it" onPress={ack} busy={busy} />
      </SheetFrame>
    </Modal>
  );
}
