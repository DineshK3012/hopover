import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import { Alert, TextInput, View } from 'react-native';

import { goToNext, stepNumber } from '@/lib/flow';
import { useMe } from '@/lib/me';
import { startAccount } from '@/lib/onboarding';
import { Body, Button, ErrorText, Field, H1, Screen, StepBar } from '@/ui/hop';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** A real calendar date in the past, or null. */
export function parseBirthday(d: string, m: string, y: string): Date | null {
  const day = Number(d), month = Number(m), year = Number(y);
  if (!Number.isInteger(day) || !Number.isInteger(month) || !Number.isInteger(year) || y.length !== 4) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  if (date > new Date() || year < new Date().getUTCFullYear() - 100) return null;
  return date;
}
export function ageOn(birth: Date, today = new Date()): number {
  let age = today.getUTCFullYear() - birth.getUTCFullYear();
  const m = today.getUTCMonth() - birth.getUTCMonth();
  if (m < 0 || (m === 0 && today.getUTCDate() < birth.getUTCDate())) age -= 1;
  return age;
}

// Step 2 · Birthday. It can't be changed later, so we ask once more before saving (an under-18 answer closes sign-up).
export default function BirthdayStep() {
  const { name } = useLocalSearchParams<{ name: string }>();
  const { refresh } = useMe();
  const [d, setD] = useState('');
  const [m, setM] = useState('');
  const [y, setY] = useState('');
  const monthRef = useRef<ComponentRef<typeof TextInput>>(null);
  const yearRef = useRef<ComponentRef<typeof TextInput>>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const birth = parseBirthday(d, m, y);
  const age = birth ? ageOn(birth) : null;

  async function save() {
    if (!birth || !name) return;
    setBusy(true);
    setError(null);
    try {
      await startAccount(name, birth.toISOString().slice(0, 10));
      goToNext(await refresh());
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  }

  function confirm() {
    if (!birth) return;
    const label = `${birth.getUTCDate()} ${MONTHS[birth.getUTCMonth()]} ${birth.getUTCFullYear()}`;
    Alert.alert(`Is ${label} right?`, 'You can’t change your birthday later.', [
      { text: 'Edit', style: 'cancel' },
      { text: 'Yes, continue', onPress: () => void save() },
    ]);
  }

  return (
    <Screen top={<StepBar {...stepNumber('birthday')} onBack={() => router.back()} />}
      footer={<Button title="Continue" onPress={confirm} busy={busy} disabled={!birth} />}>
      <H1>When’s your birthday?</H1>
      <Body>We use it to confirm you’re an adult and show your age.</Body>
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
        <View style={{ flex: 1 }}><Field label="Day" value={d} autoFocus onChangeText={(t) => { const v = t.replace(/\D/g, ''); setD(v); if (v.length === 2) monthRef.current?.focus(); }} keyboardType="number-pad" maxLength={2} placeholder="DD" accessibilityLabel="Day" /></View>
        <View style={{ flex: 1 }}><Field ref={monthRef} label="Month" value={m} onChangeText={(t) => { const v = t.replace(/\D/g, ''); setM(v); if (v.length === 2) yearRef.current?.focus(); }} keyboardType="number-pad" maxLength={2} placeholder="MM" accessibilityLabel="Month" /></View>
        <View style={{ flex: 1.4 }}><Field ref={yearRef} label="Year" value={y} onChangeText={(t) => setY(t.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={4} placeholder="YYYY" accessibilityLabel="Year" /></View>
      </View>
      <Body style={{ fontSize: 14 }}>You must be 18+. Your birthday isn’t shown, only your age.</Body>
      {/* Only adults see the preview, so it doesn't hint which year would get in. */}
      {age !== null && age >= 18 ? <Body style={{ color: '#fff' }}>Shown as “{name}, {age}”</Body> : null}
      {error ? <ErrorText>{error}</ErrorText> : null}
    </Screen>
  );
}
