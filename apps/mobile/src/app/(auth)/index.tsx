import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { toE164India } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { Body, Button, ErrorText, Field, H1, Screen } from '@/ui/hop';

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
    if (error) return setError("We couldn’t send a code. Check the number and try again.");
    router.push({ pathname: '/verify', params: { phone } });
  }

  return (
    <Screen footer={<Button title="Send code" onPress={send} busy={busy} disabled={!phone} />}>
      <H1>Let’s get you in</H1>
      <Body>We’ll text you a 6-digit code. We never show your number.</Body>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, marginTop: 12 }}>
        <View style={{ minHeight: 54, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.16)' }}>
          <Text style={{ color: '#fff', fontSize: 18 }}>+91</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Field label="Phone number" value={digits} onChangeText={setDigits} keyboardType="phone-pad" autoComplete="tel"
            textContentType="telephoneNumber" maxLength={11} placeholder="98112 34210" accessibilityLabel="Phone number" />
        </View>
      </View>
      {error ? <ErrorText>{error}</ErrorText> : null}
    </Screen>
  );
}
