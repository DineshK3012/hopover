import { color } from '@hopover/design-tokens';
import { router, Stack, useSegments } from 'expo-router';
import { useEffect, type ReactElement } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { MeProvider, useMe } from '@/lib/me';
import { SettingsProvider } from '@/lib/settings';
import { supabase } from '@/lib/supabase';
import { useSafetyCheckin } from '@/lib/use-safety-checkin';
import { ClosedAccount, PausedAccount, RestrictedAccount } from '@/ui/account-states';
import { Btn, ErrorText, Scene, Screen } from '@/ui/kit';

const LOCKED: Partial<Record<string, () => ReactElement>> = {
  paused: PausedAccount, deleting: ClosedAccount, suspended: RestrictedAccount, banned: RestrictedAccount,
};

function Gate() {
  const { me, error, refresh } = useMe();
  const segments = useSegments();
  const active = !!me && me.has_account && me.state === 'active';
  // A paused or closed account sees only its own page (it can't use the rest of the app).
  const Lock = me?.has_account ? LOCKED[me.state] : undefined;
  const inOnboarding = segments.includes('onboarding' as never);
  useSafetyCheckin(active);
  // The guards hide screens but don't move you, so send people to the right side of the app.
  // Finishing sign-up lands on the kit's "You're ready" screen.
  useEffect(() => {
    if (!me || Lock) return;
    if (!active && !inOnboarding) router.replace('/onboarding' as never);
    if (active && inOnboarding) router.replace('/ready' as never);
  }, [me, active, Lock, inOnboarding]);
  if (Lock) return <Lock />;
  if (!me) {
    return error
      ? <Screen footer={<><Btn title="Try again" onPress={() => void refresh()} /><Btn title="Sign out" kind="ghost" onPress={() => supabase.auth.signOut()} /></>}><View style={{ marginTop: 40 }}><ErrorText>{error}</ErrorText></View></Screen>
      : <Scene><View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color="#fff" /></View></Scene>;
  }
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.bg }, animation: 'fade' }}>
      <Stack.Protected guard={active}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="ready" />
        <Stack.Screen name="check-in" />
        <Stack.Screen name="zone" />
        <Stack.Screen name="time" />
        <Stack.Screen name="flight" />
        <Stack.Screen name="trip-ended" />
        <Stack.Screen name="trip" />
        <Stack.Screen name="profile/[id]" />
        <Stack.Screen name="match" options={{ animation: 'fade', gestureEnabled: false }} />
        <Stack.Screen name="chat/[id]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="meetup/[id]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="checkin/[id]" options={{ animation: 'slide_from_bottom', gestureEnabled: false }} />
        <Stack.Screen name="report/[id]" options={{ animation: 'slide_from_bottom' }} />
        <Stack.Screen name="report-sent" options={{ gestureEnabled: false }} />
        <Stack.Screen name="blocked" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="my-reports" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="inbox" options={{ animation: 'slide_from_right' }} />
          <Stack.Screen name="perks" options={{ animation: 'slide_from_right' }} />
          <Stack.Screen name="perk" options={{ animation: 'slide_from_right' }} />
          <Stack.Screen name="voucher/[id]" options={{ animation: 'slide_from_bottom' }} />
        <Stack.Screen name="emergency" options={{ animation: 'slide_from_bottom' }} />
        <Stack.Screen name="safety" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="settings" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="edit-profile" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="edit-prompts" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="edit-networking" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="privacy" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="download-data" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="delete-account" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="help" options={{ animation: 'slide_from_right' }} />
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
      <SettingsProvider>
        <Gate />
      </SettingsProvider>
    </MeProvider>
  );
}
