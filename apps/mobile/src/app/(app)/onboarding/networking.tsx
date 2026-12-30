import { router } from 'expo-router';
import { useState } from 'react';

import { goToNext, stepOf } from '@/lib/flow';
import { profileOf, useMe } from '@/lib/me';
import { setIntents } from '@/lib/onboarding';
import { Btn, StepHeader } from '@/ui/kit';
import { NetworkingEditor } from '@/ui/networking-editor';

// Step 6 · kit board "Networking-details".
export default function NetworkingStep() {
  const { me, refresh } = useMe();
  const dating = profileOf(me, 'dating');
  const [busy, setBusy] = useState(false);
  // "Do this later" keeps only the Dating profile for now; Networking can be added from the profile later.
  async function later() {
    if (!dating) return;
    setBusy(true);
    try { await setIntents(['dating'], dating.gender, dating.show_me); goToNext(await refresh(), 'networking'); }
    finally { setBusy(false); }
  }
  return (
    <NetworkingEditor saveTitle="Continue" onSaved={async () => goToNext(await refresh(), 'networking')}
      header={<StepHeader step={stepOf('networking')} onBack={router.canGoBack() ? () => router.back() : undefined} />}
      extra={dating ? <Btn title="Do this later" kind="ghost" onPress={later} disabled={busy} /> : null} />
  );
}
