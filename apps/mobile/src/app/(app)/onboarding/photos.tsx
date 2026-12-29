import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { goToNext, stepOf } from '@/lib/flow';
import { useMe } from '@/lib/me';
import { Body, Btn, Chip, Glass, Label, Mono, Note, Rise, Screen, StepHeader, Title } from '@/ui/kit';
import { PhotoGrid } from '@/ui/photo-grid';

// Step 4 · kit board "Photos": at least 3, up to 6; the first is the main photo.
export default function PhotosStep() {
  const { refresh } = useMe();
  const [count, setCount] = useState(0);
  return (
    <Screen header={<StepHeader step={stepOf('photos')} onBack={router.canGoBack() ? () => router.back() : undefined} />}
      footer={<Btn title="Continue" disabled={count < 3} onPress={async () => goToNext(await refresh(), 'photos')} />}>
      <Rise style={{ marginTop: 32 }}><Title parts="Add your photos" /></Rise>
      <Rise d={1} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, marginTop: 10 }}>
        <Body style={{ flex: 1 }}>At least 3. Faces help people find you at the café.</Body>
        <Mono style={{ fontSize: 14 }}>{count} of 6</Mono>
      </Rise>
      <Rise d={2} style={{ marginTop: 24 }}><PhotoGrid intent="dating" onChange={setCount} /></Rise>
      <Rise d={4}><Note icon="grip" style={{ marginTop: 16 }}>The first photo is your main one. Tap a photo to replace or remove it.</Note></Rise>
      <Rise d={5}>
        <Glass r={22} style={{ marginTop: 24, padding: 16 }}>
          <Label>What works best</Label>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
            <Chip title="Clear face" icon="user" />
            <Chip title="No group shots" icon="users" />
            <Chip title="Recent" icon="clock" />
          </View>
          <Note icon="lock" style={{ marginTop: 14 }}>We remove the location saved inside each photo before it’s uploaded.</Note>
        </Glass>
      </Rise>
    </Screen>
  );
}
