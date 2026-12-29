import { Stack } from 'expo-router';

import { C } from '@/ui/hop';

export default function OnboardingLayout() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.bg } }} />;
}
