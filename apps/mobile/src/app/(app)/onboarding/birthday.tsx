import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Alert, Keyboard, Modal, Pressable, TextInput, View } from 'react-native';

import { goToNext, stepOf } from '@/lib/flow';
import { useMe } from '@/lib/me';
import { startAccount } from '@/lib/onboarding';
import { Body, Btn, Chip, ErrorText, Field, font, Glass, Halo, Label, Note, Rise, Screen, SilverText, Small, StepHeader, Title, Verified } from '@/ui/kit';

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

// Step 2 · kit board "Birthday". It can't be changed later, so we ask once more before saving.
export default function BirthdayStep() {
  const { name } = useLocalSearchParams<{ name: string }>();
  const { refresh } = useMe();
  const [d, setD] = useState('');
  const [m, setM] = useState('');
  const [y, setY] = useState('');
  const monthRef = useRef<ComponentRef<typeof TextInput>>(null);
  const yearRef = useRef<ComponentRef<typeof TextInput>>(null);
  const [calendar, setCalendar] = useState(false);
  const [picked, setPicked] = useState(() => new Date(Date.UTC(1995, 0, 1)));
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
      goToNext(await refresh(), 'birthday');
    } catch (e) { setError((e as Error).message); }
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

  const digits = (v: string) => v.replace(/\D/g, '');
  return (
    <Screen header={<StepHeader step={stepOf('birthday')} onBack={() => router.back()} />}
      footer={<Btn title="Continue" onPress={confirm} busy={busy} disabled={!birth} />}>
      <Rise style={{ marginTop: 32 }}><Title parts="When’s your birthday?" /></Rise>
      <Rise d={1}><Body style={{ marginTop: 10 }}>We use it to confirm you’re an adult and show your age.</Body></Rise>
      <Rise d={2} style={{ flexDirection: 'row', gap: 10, marginTop: 32 }}>
        <View style={{ flex: 1 }}><Field label="Day" value={d} autoFocus mono center keyboardType="number-pad" maxLength={2} placeholder="DD" accessibilityLabel="Day"
          onChangeText={(t) => { const v = digits(t); setD(v); if (v.length === 2) monthRef.current?.focus(); }} /></View>
        <View style={{ flex: 1 }}><Field ref={monthRef} label="Month" value={m} mono center keyboardType="number-pad" maxLength={2} placeholder="MM" accessibilityLabel="Month"
          onChangeText={(t) => { const v = digits(t); setM(v); if (v.length === 2) yearRef.current?.focus(); }} /></View>
        <View style={{ flex: 1.5 }}><Field ref={yearRef} label="Year" value={y} mono center keyboardType="number-pad" maxLength={4} placeholder="YYYY" accessibilityLabel="Year"
          onChangeText={(t) => setY(digits(t))} /></View>
      </Rise>
      <Rise d={2}><Chip title="Pick from calendar" icon="calendar" h={34} style={{ marginTop: 14 }} onPress={() => { Keyboard.dismiss(); setCalendar(true); }} /></Rise>
      <Rise d={3}><Note icon="info" style={{ marginTop: 16 }}>You must be 18+. Your birthday isn’t shown, only your age.</Note></Rise>
      <View style={{ flex: 1, minHeight: 260, alignItems: 'center', justifyContent: 'center', paddingVertical: 24 }}>
        {/* Only adults see the age card, so it doesn't hint which year would get in. */}
        {age !== null && age >= 18 ? (
          <Rise d={0} style={{ width: '100%', maxWidth: 300, alignItems: 'center', justifyContent: 'center' }}>
            <Halo size={400} opacity={0.09} />
            <Glass rim r={28} style={{ width: '100%', padding: 24, alignItems: 'center', gap: 6 }}>
              <Verified size={32} />
              <Label style={{ marginTop: 8 }}>You’re</Label>
              <SilverText style={{ fontFamily: font.serifItalic, fontSize: 68, lineHeight: 72, letterSpacing: -1 }}>{String(age)}</SilverText>
              <Small style={{ marginTop: 4 }}>Shown as “{name}, {age}”</Small>
            </Glass>
          </Rise>
        ) : null}
      </View>
      {error ? <ErrorText>{error}</ErrorText> : null}
      <Modal visible={calendar} transparent animationType="fade" onRequestClose={() => setCalendar(false)}>
        <Pressable accessibilityLabel="Close calendar" style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' }} onPress={() => setCalendar(false)}>
          <Pressable onPress={() => undefined} style={{ margin: 12, marginBottom: 34 }}>
            <Glass strong rim r={28} style={{ padding: 16, gap: 8 }}>
              <Label>Your birthday</Label>
              <DateTimePicker value={picked} mode="date" display="spinner" themeVariant="dark" textColor="#fff"
                maximumDate={new Date()} minimumDate={new Date(Date.UTC(new Date().getUTCFullYear() - 100, 0, 1))}
                onChange={(_e, date) => date && setPicked(date)} />
              <Btn title="Use this date" onPress={() => {
                setD(String(picked.getDate()).padStart(2, '0')); setM(String(picked.getMonth() + 1).padStart(2, '0')); setY(String(picked.getFullYear()));
                setCalendar(false);
              }} />
              <Btn title="Cancel" kind="ghost" onPress={() => setCalendar(false)} />
            </Glass>
          </Pressable>
        </Pressable>
      </Modal>
    </Screen>
  );
}
