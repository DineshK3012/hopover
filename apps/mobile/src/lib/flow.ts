import { router } from 'expo-router';

import { nextStep, type Me } from './me';

export type OnboardingRoute = 'name' | 'birthday' | 'intent' | 'photos' | 'prompts' | 'networking' | 'selfie' | 'location' | 'rules';

/** Kit order and numbering: 1 name … 9 house rules ("n/9" in the header). */
const ORDER: OnboardingRoute[] = ['name', 'birthday', 'intent', 'photos', 'prompts', 'networking', 'selfie', 'location', 'rules'];
export const stepOf = (r: OnboardingRoute) => ORDER.indexOf(r) + 1;

/**
 * Go to the next unfinished step. Selfie (7) and location (8) aren't stored, so the first time the
 * saved progress reaches "house rules" we pass through them; "done" needs no navigation (the layout does it).
 */
export function goToNext(me: Me | null, from?: OnboardingRoute) {
  if (!me) return;
  const step = nextStep(me);
  if (step === 'done') return;
  if (step === 'rules' && from !== 'selfie' && from !== 'location' && from !== 'rules') {
    router.replace('/onboarding/selfie' as never);
    return;
  }
  router.replace(`/onboarding/${step === 'name' ? '' : step}` as never);
}
