import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { useScrollToEndOnKeyboard } from '@/lib/keyboard';
import { REASONS, report, type Reason } from '@/lib/safety';
import { BackHeader, Btn, C, Check, Checkbox, ErrorText, Field, font, Note, Rise, Screen, Title } from '@/ui/kit';

// Kit board "Report" (HOP-091). `id` is the profile being reported.
export default function Report() {
  const { id, name } = useLocalSearchParams<{ id: string; name: string }>();
  const [reason, setReason] = useState<Reason | null>(null);
  const [details, setDetails] = useState('');
  const [alsoBlock, setAlsoBlock] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const keepNoteInView = useScrollToEndOnKeyboard(scroll);

  async function send() {
    if (!reason) return;
    setBusy(true); setError(null);
    try {
      await report(id, reason, details, alsoBlock);
      router.replace({ pathname: '/report-sent' as never, params: { name, blocked: alsoBlock ? '1' : '' } });
    } catch (e) { setError((e as Error).message); setBusy(false); }
  }

  return (
    <Screen scrollRef={scroll} header={<BackHeader onBack={() => router.back()} title={`Report ${name}`} />}
      footer={<Btn title="Submit report" onPress={send} busy={busy} disabled={!reason} />}>
      <Rise style={{ marginTop: 8 }}><Title parts="What happened?" size="h2" /></Rise>
      <Rise d={1} style={{ marginTop: 14, gap: 6 }}>
        {REASONS.map((r) => {
          const on = reason === r.value;
          return (
            <Pressable key={r.value} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => setReason(r.value)}
              style={{ flexDirection: 'row', alignItems: 'center', minHeight: 52, paddingHorizontal: 14, borderRadius: 16,
                borderWidth: 1, borderColor: on ? 'rgba(255,255,255,0.7)' : 'transparent', backgroundColor: on ? C.glass2 : 'transparent' }}>
              <Text style={{ flex: 1, fontFamily: font.medium, fontSize: 15, color: '#fff' }}>{r.label}</Text>
              <Check on={on} size={24} />
            </Pressable>
          );
        })}
      </Rise>
      {reason === 'images_of_me' ? (
        <Rise style={{ marginTop: 10 }}><Note icon="image">Their photos are hidden straight away while our team checks.</Note></Rise>
      ) : null}
      <Rise d={2} style={{ marginTop: 18 }}>
        <Field label="Details (optional)" placeholder="Anything that helps us understand" value={details} onChangeText={setDetails}
          multiline maxLength={1000} style={{ minHeight: 96, textAlignVertical: 'top' }}
          onFocus={keepNoteInView} />
      </Rise>
      <Rise d={3} style={{ marginTop: 16, gap: 12 }}>
        <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: alsoBlock }} onPress={() => setAlsoBlock(!alsoBlock)}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Checkbox on={alsoBlock} />
          <Text style={{ fontFamily: font.medium, fontSize: 15, color: '#fff' }}>Also block {name}</Text>
        </Pressable>
        <Note icon="shield">{name} won’t know you reported them. Our team reviews within 24 h, urgent cases faster.</Note>
      </Rise>
      {error ? <View style={{ marginTop: 12 }}><ErrorText>{error}</ErrorText></View> : null}
    </Screen>
  );
}
