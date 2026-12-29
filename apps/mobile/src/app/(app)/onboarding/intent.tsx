import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import type { Intent } from '@/lib/api';
import { goToNext, stepOf } from '@/lib/flow';
import { profileOf, useMe, type Gender } from '@/lib/me';
import { setIntents } from '@/lib/onboarding';
import { Body, Btn, Check, Chip, ErrorText, font, Glass, Label, Note, Rise, Screen, Small, StepHeader, Tile, Title, type IconName } from '@/ui/kit';

const I_AM: { g: Gender; label: string }[] = [{ g: 'woman', label: 'Woman' }, { g: 'man', label: 'Man' }, { g: 'nonbinary', label: 'Non-binary' }];
const SHOW_ME: { v: Gender[]; label: string }[] = [
  { v: ['woman'], label: 'Women' }, { v: ['man'], label: 'Men' }, { v: ['woman', 'man', 'nonbinary', 'other'], label: 'Everyone' },
];
const OPTIONS: { intent: Intent; title: string; text: string; icon: IconName }[] = [
  { intent: 'dating', title: 'Dating', text: 'Meet someone for a coffee, a chat, or more.', icon: 'like' },
  { intent: 'networking', title: 'Networking', text: 'Swap ideas with people in your field.', icon: 'briefcase' },
];

// Step 3 · kit board "Intent". Dating also asks who you are and who you'd like to meet (matching needs it;
// not on the kit board yet, styled with the kit's chips).
export default function IntentStep() {
  const { me, refresh } = useMe();
  const dating = profileOf(me, 'dating');
  const [intents, setIntentsState] = useState<Intent[]>(() =>
    me && me.has_account ? me.profiles.map((p) => p.intent) : []);
  const [gender, setGender] = useState<Gender | null>(dating?.gender ?? null);
  const [showMe, setShowMe] = useState<Gender[] | null>(dating?.show_me ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const wantsDating = intents.includes('dating');
  const ok = intents.length > 0 && (!wantsDating || (!!gender && !!showMe?.length));
  const toggle = (i: Intent) => setIntentsState((cur) => (cur.includes(i) ? cur.filter((x) => x !== i) : [...cur, i]));

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await setIntents(intents, wantsDating ? gender : null, wantsDating ? showMe : null);
      goToNext(await refresh(), 'intent');
    } catch (e) { setError((e as Error).message); }
    setBusy(false);
  }

  return (
    <Screen header={<StepHeader step={stepOf('intent')} onBack={router.canGoBack() ? () => router.back() : undefined} />}
      footer={<Btn title="Continue" onPress={save} busy={busy} disabled={!ok} />}>
      <Rise style={{ marginTop: 32 }}><Title parts="What brings you here?" /></Rise>
      <Rise d={1}><Body style={{ marginTop: 10 }}>Pick one or both.</Body></Rise>
      <View style={{ gap: 12, marginTop: 28 }}>
        {OPTIONS.map((o, i) => {
          const on = intents.includes(o.intent);
          return (
            <Rise key={o.intent} d={2 + i}>
              <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={`${o.title}. ${o.text}`} onPress={() => toggle(o.intent)}
                style={({ pressed }) => [pressed && { transform: [{ scale: 0.98 }] }]}>
                <Glass rim r={22} style={[{ padding: 18, gap: 14 }, on && { borderColor: 'rgba(255,255,255,0.6)', shadowColor: '#fff', shadowOpacity: 0.14, shadowRadius: 18, shadowOffset: { width: 0, height: 0 } }]}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <Tile icon={o.icon} on={on} size={56} />
                    <Check on={on} />
                  </View>
                  <View>
                    <Text style={{ fontFamily: font.semibold, fontSize: 24, letterSpacing: -0.48, color: '#fff' }}>{o.title}</Text>
                    <Small style={{ marginTop: 4 }}>{o.text}</Small>
                  </View>
                </Glass>
              </Pressable>
            </Rise>
          );
        })}
      </View>
      <Rise d={4}><Note icon="refresh" style={{ marginTop: 20 }}>You get a separate profile for each. Switch any time.</Note></Rise>
      {wantsDating ? (
        <Rise d={0} style={{ marginTop: 24, gap: 10 }}>
          <Label>For Dating, I’m a</Label>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {I_AM.map((o) => <Chip key={o.g} title={o.label} h={38} on={gender === o.g} onPress={() => setGender(o.g)} />)}
          </View>
          <Label style={{ marginTop: 10 }}>Show me</Label>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {SHOW_ME.map((o) => <Chip key={o.label} title={o.label} h={38} on={JSON.stringify(showMe) === JSON.stringify(o.v)} onPress={() => setShowMe(o.v)} />)}
          </View>
          <Note icon="lock" style={{ marginTop: 4 }}>Used only to match you. Never shown on your profile.</Note>
        </Rise>
      ) : null}
      {error ? <View style={{ marginTop: 16 }}><ErrorText>{error}</ErrorText></View> : null}
    </Screen>
  );
}
