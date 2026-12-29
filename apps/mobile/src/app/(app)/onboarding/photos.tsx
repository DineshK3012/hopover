import { useState } from 'react';

import { goToNext, stepNumber } from '@/lib/flow';
import { useMe } from '@/lib/me';
import { Body, Button, H1, Label, Screen, StepBar } from '@/ui/hop';
import { PhotoGrid } from '@/ui/photo-grid';

// Step 4 · Dating photos: at least 3, up to 6. The first is the main photo.
export default function PhotosStep() {
  const { refresh } = useMe();
  const [count, setCount] = useState(0);
  return (
    <Screen scroll top={<StepBar {...stepNumber('photos')} />}
      footer={<Button title="Continue" disabled={count < 3} onPress={async () => goToNext(await refresh())} />}>
      <H1>Add your photos</H1>
      <Body>At least 3. Faces help people find you at the café.</Body>
      <Label>{count} of 6 · Dating profile</Label>
      <PhotoGrid intent="dating" onChange={setCount} />
      <Body style={{ fontSize: 14 }}>The first photo is your main one. Clear face, no group shots, recent. We remove location data from every photo.</Body>
    </Screen>
  );
}
