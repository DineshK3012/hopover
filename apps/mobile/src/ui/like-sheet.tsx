import { Image } from 'expo-image';
import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import type { Intent } from '@/lib/api';
import { sendLike, type LikeTarget } from '@/lib/discovery';

import { Btn, C, Chip, ErrorText, Field, font, Glass, IconBtn, Label, Mono, Note, Small } from './kit';

const PURPOSES = [
  { value: 'advice', label: 'Advice' },
  { value: 'hiring', label: 'Hiring' },
  { value: 'partnership', label: 'Partnership' },
  { value: 'chat', label: 'Just chat' },
] as const;

const OPENERS = ['What’s your next stop?', 'Window or aisle, honestly?', 'Coffee before you board?'];

/**
 * Kit boards "Like-sheet" (dating: a like on a prompt, photo or the whole profile, with an optional note)
 * and "Connect-sheet" (networking: a request with what it's about and an intro note).
 */
export function LikeSheet({ to, name, intent, target, onClose, onSent }: {
  to: string; name: string; intent: Intent; target: LikeTarget | null;
  onClose: () => void; onSent: (matchId: string | null) => void;
}) {
  return (
    <Modal visible={!!target} transparent animationType="slide" onRequestClose={onClose}>
      {target ? <Sheet key={to + target.kind + ('id' in target ? target.id : '')} {...{ to, name, intent, target, onClose, onSent }} /> : null}
    </Modal>
  );
}

function Sheet({ to, name, intent, target, onClose, onSent }: {
  to: string; name: string; intent: Intent; target: LikeTarget; onClose: () => void; onSent: (matchId: string | null) => void;
}) {
  const net = intent === 'networking';
  const max = net ? 200 : 140;
  const [note, setNote] = useState('');
  const [purpose, setPurpose] = useState<string | null>(null);
  const [busy, setBusy] = useState<null | 'note' | 'plain'>(null);
  const [error, setError] = useState<string | null>(null);

  async function send(withNote: boolean) {
    setBusy(withNote ? 'note' : 'plain'); setError(null);
    try { onSent(await sendLike(to, target, withNote ? note : '', purpose ?? undefined)); }
    catch (e) { setError((e as Error).message); setBusy(null); }
  }

  const what = target.kind === 'prompt' ? 'prompt' : target.kind === 'photo' ? 'photo' : 'profile';
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, justifyContent: 'flex-end' }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Close" style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.6)' }]} onPress={onClose} />
      <Glass strong rim r={30} style={{ margin: 10, marginBottom: 28, padding: 18, gap: 14, backgroundColor: C.bg }}>
        <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: C.line3, marginTop: -6 }} />
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text accessibilityRole="header" style={{ fontFamily: font.semibold, fontSize: 18, color: '#fff' }}>
            {net ? `Connect with ${name}` : `Like ${name}’s ${what}`}
          </Text>
          <IconBtn name="close" label="Close" plain onPress={onClose} />
        </View>

        {target.kind === 'prompt' ? (
          <Glass r={18} style={{ padding: 14 }}>
            <Label>{target.label}</Label>
            <Text style={{ fontFamily: font.medium, fontSize: 15, lineHeight: 21, color: '#fff', marginTop: 4 }}>“{target.answer}”</Text>
          </Glass>
        ) : target.kind === 'photo' && target.url ? (
          <Image source={{ uri: target.url }} style={{ height: 120, borderRadius: 18 }} contentFit="cover" accessibilityLabel={`${name}’s photo`} />
        ) : null}

        {net ? (
          <View style={{ gap: 8 }}>
            <Label>What’s it about?</Label>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {PURPOSES.map((p) => <Chip key={p.value} title={p.label} h={36} on={purpose === p.value} onPress={() => setPurpose(purpose === p.value ? null : p.value)} />)}
            </View>
          </View>
        ) : null}

        <Field label={net ? 'Intro note' : 'Add a note (optional)'} value={note} onChangeText={(t) => setNote(t.slice(0, max))} multiline maxLength={max}
          placeholder={net ? `Say why ${name}, and why now.` : 'Say what caught your eye'}
          style={{ minHeight: 84, textAlignVertical: 'top', fontSize: 16, lineHeight: 22 }}
          hint={<View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Small>{net ? 'Specific beats generic.' : 'A specific line beats “hey”.'}</Small>
            <Mono style={{ fontSize: 12, color: C.text3 }}>{note.length}/{max}</Mono>
          </View>} />
        {!net && !note ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {OPENERS.map((o) => <Chip key={o} title={o} h={34} onPress={() => setNote(o)} />)}
          </View>
        ) : null}

        <Note icon={net ? 'eye' : 'lock'}>{net ? `${name} sees your note with the request.` : 'They’ll see your note only if they like you back.'}</Note>
        {error ? <ErrorText>{error}</ErrorText> : null}
        <Btn title={net ? 'Send request' : 'Send like'} icon={net ? 'send' : 'like'} onPress={() => send(true)} busy={busy === 'note'} disabled={!!busy || !note.trim()} />
        <Btn title={net ? 'Send without a note' : 'Like without a note'} kind="ghost" onPress={() => send(false)} busy={busy === 'plain'} disabled={!!busy} />
      </Glass>
    </KeyboardAvoidingView>
  );
}
