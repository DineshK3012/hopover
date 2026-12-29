import { useState } from 'react';
import { View } from 'react-native';

import type { Intent } from '@/lib/api';
import { goToNext, stepNumber } from '@/lib/flow';
import { profileOf, useMe, type Gender } from '@/lib/me';
import { setIntents } from '@/lib/onboarding';
import { Body, Button, Chip, ErrorText, H1, Label, Screen, StepBar } from '@/ui/hop';

const I_AM: { g: Gender; label: string }[] = [{ g: 'woman', label: 'Woman' }, { g: 'man', label: 'Man' }, { g: 'nonbinary', label: 'Non-binary' }];
const SHOW_ME: { v: Gender[]; label: string }[] = [
  { v: ['woman'], label: 'Women' }, { v: ['man'], label: 'Men' }, { v: ['woman', 'man', 'nonbinary', 'other'], label: 'Everyone' },
];

// Step 3 · Intent. Dating also asks who you are and who you'd like to meet (needed for matching).
export default function IntentStep() {
  const { me, refresh } = useMe();
  const dating = profileOf(me, 'dating');
  const [intents, setIntentsState] = useState<Intent[]>(() =>
    me && me.has_account && me.profiles.length ? me.profiles.map((p) => p.intent) : []);
  const [gender, setGender] = useState<Gender | null>(dating?.gender ?? null);
  const [showMe, setShowMe] = useState<Gender[] | null>(dating?.show_me ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const wantsDating = intents.includes('dating');
  const ok = intents.length > 0 && (!wantsDating || (gender && showMe?.length));

  const toggle = (i: Intent) => setIntentsState((cur) => (cur.includes(i) ? cur.filter((x) => x !== i) : [...cur, i]));

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await setIntents(intents, wantsDating ? gender : null, wantsDating ? showMe : null);
      goToNext(await refresh());
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  }

  return (
    <Screen scroll top={<StepBar {...stepNumber('intent')} />} footer={<Button title="Continue" onPress={save} busy={busy} disabled={!ok} />}>
      <H1>What brings you here?</H1>
      <Body>Pick one or both.</Body>
      <View style={{ gap: 8 }}>
        <Chip title="Dating" sub="Meet someone for a coffee, a chat, or more." on={intents.includes('dating')} onPress={() => toggle('dating')} />
        <Chip title="Networking" sub="Swap ideas with people in your field." on={intents.includes('networking')} onPress={() => toggle('networking')} />
      </View>
      <Body style={{ fontSize: 14 }}>You get a separate profile for each. Switch any time.</Body>
      {wantsDating ? (
        <>
          <Label>I’m a</Label>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {I_AM.map((o) => <Chip key={o.g} title={o.label} on={gender === o.g} onPress={() => setGender(o.g)} />)}
          </View>
          <Label>Show me</Label>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {SHOW_ME.map((o) => <Chip key={o.label} title={o.label} on={JSON.stringify(showMe) === JSON.stringify(o.v)} onPress={() => setShowMe(o.v)} />)}
          </View>
        </>
      ) : null}
      {error ? <ErrorText>{error}</ErrorText> : null}
    </Screen>
  );
}
