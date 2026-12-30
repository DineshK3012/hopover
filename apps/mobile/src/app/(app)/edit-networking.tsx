import { router } from 'expo-router';

import { useMe } from '@/lib/me';
import { BackHeader } from '@/ui/kit';
import { NetworkingEditor } from '@/ui/networking-editor';

// Edit profile → Networking details. Photos are edited on Edit profile itself.
export default function EditNetworking() {
  const { refresh } = useMe();
  return (
    <NetworkingEditor photos={false} saveTitle="Save" header={<BackHeader onBack={() => router.back()} title="Networking details" />}
      onSaved={async () => { await refresh(); router.back(); }} />
  );
}
