import { router } from 'expo-router';

import { nextStep, STEPS, type Me, type Step } from './me';

/** Go to the next unfinished sign-up step. "done" needs no navigation: the layout guard switches to the app. */
export function goToNext(me: Me | null) {
  if (!me) return;
  const step = nextStep(me);
  if (step === 'done') return;
  router.replace(`/onboarding/${step === 'name' ? '' : step}` as never);
}

/** "n of m" for the progress label; birthday sits between name and intent. */
export function stepNumber(step: Step | 'birthday'): { step: number; of: number } {
  const order: (Step | 'birthday')[] = ['name', 'birthday', ...STEPS.slice(1)];
  return { step: Math.max(1, order.indexOf(step) + 1), of: order.length };
}
