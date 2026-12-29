import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { maskPhone } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { Body, Button, ErrorText, Field, H1, Screen } from '@/ui/hop';

export default function Verify() {
  const { phone } = useLocalSearchParams<{ phone: string }>();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function verify(token: string) {
    if (!phone || token.length !== 6) return;
    setBusy(true);
    setError(null);
    const { error } = await supabase.auth.verifyOtp({ phone, token, type: 'sms' });
    setBusy(false);
    // On success the auth guard in the root layout moves to the app on its own.
    if (error) setError("That code didn’t work. Check it, or go back and send a new one.");
  }

  return (
    <Screen footer={<>
      <Button title="Verify" onPress={() => verify(code)} busy={busy} disabled={code.length !== 6} />
      <Button title="Change number" kind="ghost" onPress={() => router.back()} />
    </>}>
      <H1>Enter the 6-digit code</H1>
      <Body>Sent to {phone ? maskPhone(phone) : 'your phone'}.</Body>
      <Field label="Code" value={code} keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode"
        maxLength={6} autoFocus accessibilityLabel="6-digit code" style={{ letterSpacing: 8, fontVariant: ['tabular-nums'] }}
        onChangeText={(t) => {
          const c = t.replace(/\D/g, '');
          setCode(c);
          if (c.length === 6) verify(c);
        }} />
      {error ? <ErrorText>{error}</ErrorText> : null}
    </Screen>
  );
}
