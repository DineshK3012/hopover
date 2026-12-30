import { useState } from 'react';
import { Alert, Modal, Pressable, Text, View } from 'react-native';

import { setHidden } from '@/lib/api';
import { leaveToChats, openEmergency, openReport, openSafety } from '@/lib/routes';
import { unmatch } from '@/lib/safety';

import { BlockSheet } from './block-sheet';
import { C, ErrorText, font, Icon, IconBtn, SheetFrame, Small, Tile, type IconName } from './kit';

/**
 * Kit board "Safety-sheet" (part of HOP-092): the tools in every chat. Sharing the meetup and the
 * Safety centre come later.
 */
export function SafetySheet({ visible, onClose, matchId, profileId, name, photo }: {
  visible: boolean; onClose: () => void; matchId: string; profileId: string; name: string; photo?: string;
}) {
  const [blocking, setBlocking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hidden, setHiddenNow] = useState(false);

  async function hide() {
    setError(null);
    try { await setHidden(true); setHiddenNow(true); } catch (e) { setError((e as Error).message); }
  }
  function confirmUnmatch() {
    Alert.alert(`Unmatch ${name}?`, 'This ends your chat and any meetup. They won’t be told why.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Unmatch', style: 'destructive', onPress: async () => {
        try { await unmatch(matchId); onClose(); leaveToChats(); } catch (e) { setError((e as Error).message); }
      } },
    ]);
  }
  const emergency = () => { onClose(); openEmergency(); };
  const report = () => { onClose(); openReport(profileId, name); };

  return (
    <>
      {/* stays open while the block confirmation opens over it: iOS can't present one modal while another is closing */}
      <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
        <SheetFrame onClose={onClose}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Tile icon="shield" size={40} />
            <View style={{ flex: 1 }}>
              <Text accessibilityRole="header" style={{ fontFamily: font.semibold, fontSize: 18, color: '#fff' }}>Safety</Text>
              <Small>With {name} · only you see this</Small>
            </View>
            <IconBtn name="close" label="Close" onPress={onClose} />
          </View>
          <View style={{ gap: 4 }}>
            <Row icon={hidden ? 'eye' : 'eye-off'} title={hidden ? 'You’re hidden' : 'Hide me now'}
              sub={hidden ? 'Appear again from your trip pass' : 'Instantly disappear from discovery'} on={!hidden} onPress={hidden ? undefined : hide} />
            <Row icon="close" title="Unmatch" sub="End the chat quietly" onPress={confirmUnmatch} />
            <Row icon="block" title="Block" sub="They can’t see or message you" onPress={() => setBlocking(true)} />
            <Row icon="flag" title="Report" sub="Tell us what happened" chevron onPress={report} />
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Emergency, call 112" onPress={emergency}
            style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 18,
              borderWidth: 1.5, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.5)' }, pressed && { opacity: 0.7 }]}>
            <Tile icon="alert-circle" size={36} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: font.semibold, fontSize: 15, color: '#fff' }}>Emergency 112</Text>
              <Small>Call local emergency services</Small>
            </View>
          </Pressable>
          {error ? <ErrorText>{error}</ErrorText> : null}
          <Pressable accessibilityRole="button" onPress={() => { onClose(); openSafety(); }}
            style={{ flexDirection: 'row', alignSelf: 'center', alignItems: 'center', gap: 6, padding: 8 }}>
            <Small style={{ color: '#fff' }}>Safety centre</Small>
            <Icon name="chev-right" size={14} color={C.text2} />
          </Pressable>
        </SheetFrame>
        <BlockSheet visible={blocking} profileId={profileId} name={name} photo={photo}
          onClose={() => setBlocking(false)} onBlocked={() => { setBlocking(false); onClose(); leaveToChats(); }} />
      </Modal>

    </>
  );
}

function Row({ icon, title, sub, onPress, on, chevron }: { icon: IconName; title: string; sub: string; onPress?: () => void; on?: boolean; chevron?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${title}. ${sub}`} disabled={!onPress} onPress={onPress}
      style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: 16,
        backgroundColor: on ? C.glass2 : 'transparent', borderWidth: on ? 1 : 0, borderColor: C.line2 }, pressed && { backgroundColor: C.glass1 }]}>
      <Tile icon={icon} on={on} size={36} />
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: font.semibold, fontSize: 15, color: '#fff' }}>{title}</Text>
        <Small>{sub}</Small>
      </View>
      {chevron ? <Icon name="chev-right" size={18} color={C.text3} /> : null}
    </Pressable>
  );
}
