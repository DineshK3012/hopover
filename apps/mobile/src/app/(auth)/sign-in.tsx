import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Text, View } from 'react-native';

import { toE164India } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { BackHeader, Body, Btn, C, ErrorText, Field, font, Glass, Icon, Label, Note, Rise, Screen, Title } from '@/ui/kit';

// Kit board "Sign-in". Apple and Google sign-in are HOP-021 (not wired yet): they say "coming soon".
const soon = () => Alert.alert('Coming soon', 'Apple and Google sign-in aren’t switched on yet. Use your phone number for now.');

export default function SignIn() {
  const [digits, setDigits] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const phone = toE164India(digits);

  async function send() {
    if (!phone) return;
    setBusy(true);
    setError(null);
    const { error } = await supabase.auth.signInWithOtp({ phone });
    setBusy(false);
    if (error) return setError('We couldn’t send a code. Check the number and try again.');
    router.push({ pathname: '/verify', params: { phone } });
  }

  return (
    <Screen header={<BackHeader onBack={router.canGoBack() ? () => router.back() : undefined} />}
      footer={<Btn title="Continue with phone number" onPress={send} busy={busy} disabled={!phone} />}>
      <Rise>
        <Glass rim r={22} style={{ width: 64, height: 64, marginTop: 32, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="lock" size={28} strokeWidth={1.4} />
        </Glass>
      </Rise>
      <Rise d={1} style={{ marginTop: 28 }}><Title parts="Let’s get you in" /></Rise>
      <Rise d={2}><Body style={{ marginTop: 8 }}>One account, two profiles. About two minutes.</Body></Rise>
      <Rise d={3} style={{ gap: 10, marginTop: 28 }}>
        <Btn title="Continue with Apple" kind="glass" icon="user" onPress={soon} />
        <Btn title="Continue with Google" kind="glass" icon="mail" onPress={soon} />
      </Rise>
      <Rise d={3} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 24 }}>
        <View style={{ flex: 1, height: 1, backgroundColor: C.line2 }} /><Label>or use your phone</Label><View style={{ flex: 1, height: 1, backgroundColor: C.line2 }} />
      </Rise>
      <Rise d={4} style={{ marginTop: 20, gap: 8 }}>
        <Label>Phone number</Label>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Glass r={16} style={{ minHeight: 56, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text style={{ fontFamily: font.mono, fontSize: 17, color: '#fff' }}>+91</Text>
            <Icon name="chev-down" size={16} color={C.text3} />
          </Glass>
          <View style={{ flex: 1 }}>
            <Field value={digits} onChangeText={setDigits} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber"
              maxLength={11} placeholder="98112 34210" accessibilityLabel="Phone number" mono style={{ fontSize: 17, letterSpacing: 0.4 }} />
          </View>
        </View>
      </Rise>
      <Rise d={5}><Note icon="lock" style={{ marginTop: 16 }}>We never post anything or show your number.</Note></Rise>
      {error ? <View style={{ marginTop: 16 }}><ErrorText>{error}</ErrorText></View> : null}
    </Screen>
  );
}
