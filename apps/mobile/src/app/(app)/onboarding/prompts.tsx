import { router } from 'expo-router';

import { goToNext, stepOf } from '@/lib/flow';
import { useMe } from '@/lib/me';
import { StepHeader } from '@/ui/kit';
import { PromptEditor } from '@/ui/prompt-editor';

// Step 5 · kit boards "Prompts" and "Prompt-picker".
export default function PromptsStep() {
  const { refresh } = useMe();
  return (
    <PromptEditor intent="dating" saveTitle="Continue" onSaved={async () => goToNext(await refresh(), 'prompts')}
      header={<StepHeader step={stepOf('prompts')} onBack={router.canGoBack() ? () => router.back() : undefined} />} />
  );
}
