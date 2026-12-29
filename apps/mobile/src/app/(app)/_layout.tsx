import { router, Stack, useSegments } from 'expo-router';
import { useEffect } from 'react';

import { MeProvider, useMe } from '@/lib/me';
import { supabase } from '@/lib/supabase';
import { Body, Button, C, ErrorText, Screen } from '@/ui/hop';

function Gate() {
  const { me, error, refresh } = useMe();
  const segments = useSegments();
  const active = !!me && me.has_account && me.state === 'active';
  const inOnboarding = segments.includes('onboarding' as never);
  // The guards hide screens but don't move you: opening the app at "/" mid-sign-up showed a blank screen.
  useEffect(() => {
    if (!me) return;
    if (!active && !inOnboarding) router.replace('/onboarding' as never);
    if (active && inOnboarding) router.replace('/');
  }, [me, active, inOnboarding]);
  if (!me) {
    return error
      ? <Screen footer={<><Button title="Try again" onPress={() => void refresh()} /><Button title="Sign out" kind="ghost" onPress={() => supabase.auth.signOut()} /></>}><ErrorText>{error}</ErrorText></Screen>
      : <Screen><Body>Loading…</Body></Screen>;
  }
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.bg } }}>
      <Stack.Protected guard={active}>
        <Stack.Screen name="index" />
        <Stack.Screen name="check-in" />
      </Stack.Protected>
      <Stack.Protected guard={!active}>
        <Stack.Screen name="onboarding" />
      </Stack.Protected>
    </Stack>
  );
}

export default function AppLayout() {
  return (
    <MeProvider>
      <Gate />
    </MeProvider>
  );
}
