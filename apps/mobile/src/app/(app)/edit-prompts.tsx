import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';

import type { Intent } from '@/lib/api';
import { useMe } from '@/lib/me';
import { myProfile } from '@/lib/profile';
import { BackHeader, Loading, Scene } from '@/ui/kit';
import { PromptEditor, type Answer } from '@/ui/prompt-editor';

// Edit profile → Prompts: the sign-up prompt editor, filled with your answers.
export default function EditPrompts() {
  const { intent } = useLocalSearchParams<{ intent: Intent }>();
  const { refresh } = useMe();
  const [initial, setInitial] = useState<Answer[] | null>(null);
  useEffect(() => {
    myProfile(intent).then((p) => setInitial((p?.prompts ?? []).map((q) => ({
      prompt: { id: q.prompt_id, category: q.category, text: q.text }, text: q.answer }))))
      .catch(() => setInitial([]));
  }, [intent]);
  if (!initial) return <Scene><Loading /></Scene>;
  return (
    <PromptEditor intent={intent} initial={initial} saveTitle="Save prompts" header={<BackHeader onBack={() => router.back()} title="Prompts" />}
      onSaved={async () => { await refresh(); router.back(); }} />
  );
}
