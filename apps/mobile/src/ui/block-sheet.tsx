import { Image } from 'expo-image';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { block } from '@/lib/discovery';

import { Btn, C, ErrorText, font, Glass, Icon, Small, type IconName } from './kit';

/** Kit board "Block-confirm". Reporting (HOP-091) and unblocking (Safety centre) come later. */
export function BlockSheet({ visible, profileId, name, photo, onClose, onBlocked }: {
  visible: boolean; profileId: string; name: string; photo?: string; onClose: () => void; onBlocked: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function go() {
    setBusy(true); setError(null);
    try { await block(profileId); onBlocked(); } catch (e) { setError((e as Error).message); setBusy(false); }
  }

  const points: [IconName, string][] = [
    ['eye-off', 'You won’t see each other on this trip or any other.'],
    ['chat-off', 'Any chat or meetup between you ends now.'],
    ['shield', `${name} isn’t told.`],
  ];
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: 'center', padding: 16 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.7)' }]} onPress={onClose} />
        <Glass strong rim r={28} style={{ padding: 20, gap: 14, backgroundColor: C.bg }}>
          <View style={{ alignItems: 'center', gap: 10 }}>
            <View>
              {photo ? <Image source={{ uri: photo }} style={{ width: 56, height: 56, borderRadius: 28 }} contentFit="cover" />
                : <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: C.glass2 }} />}
              <View style={{ position: 'absolute', right: -4, bottom: -4, width: 24, height: 24, borderRadius: 12, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="block" size={14} color="#000" />
              </View>
            </View>
            <Text accessibilityRole="header" style={{ fontFamily: font.semibold, fontSize: 20, color: '#fff' }}>Block {name}?</Text>
          </View>
          <View style={{ gap: 10 }}>
            {points.map(([icon, text]) => (
              <View key={text} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Icon name={icon} size={16} color={C.text2} /><Small style={{ flex: 1 }}>{text}</Small>
              </View>
            ))}
          </View>
          {error ? <ErrorText>{error}</ErrorText> : null}
          <Btn title="Block" onPress={go} busy={busy} />
          <Btn title="Cancel" kind="ghost" onPress={onClose} />
        </Glass>
      </View>
    </Modal>
  );
}
