import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { maskPhone } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { BackHeader, Body, Btn, C, CodeBoxes, ErrorText, Glass, Icon, Label, Mono, Rise, Screen, Small, Title } from '@/ui/kit';

const RESEND_AFTER = 30;

// Kit board "Verify-code": six boxes, resend countdown, auto-submit note.
export default function Verify() {
  const { phone } = useLocalSearchParams<{ phone: string }>();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [left, setLeft] = useState(RESEND_AFTER);

  useEffect(() => {
    const t = setInterval(() => setLeft((s) => (s > 0 ? s - 1 : 0)), 1000);
    return () => clearInterval(t);
  }, []);

  async function verify(token: string) {
    if (!phone || token.length !== 6) return;
    setBusy(true);
    setError(null);
    const { error } = await supabase.auth.verifyOtp({ phone, token, type: 'sms' });
    setBusy(false);
    // On success the auth guard in the root layout moves to the app on its own.
    if (error) { setError('That code didn’t work. Check it, or send a new one.'); setCode(''); }
  }

  async function resend() {
    if (!phone || left > 0) return;
    setLeft(RESEND_AFTER);
    await supabase.auth.signInWithOtp({ phone });
  }

  return (
    <Screen header={<BackHeader onBack={() => router.back()} />} footer={<Btn title="Verify" onPress={() => verify(code)} busy={busy} disabled={code.length !== 6} />}>
      <Rise d={1} style={{ marginTop: 32 }}><Title parts={['Enter the ', { silver: '6-digit' }, ' code']} /></Rise>
      <Rise d={2} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10, flexWrap: 'wrap' }}>
        <Body>Sent to</Body><Mono style={{ fontSize: 16 }}>{phone ? maskPhone(phone) : ''}</Mono>
        <Btn title="Change" kind="ghost" sm onPress={() => router.back()} style={{ marginLeft: -4 }} />
      </Rise>
      <Rise d={3} style={{ marginTop: 32 }}>
        <Label style={{ marginBottom: 10 }}>Code</Label>
        <CodeBoxes value={code} onChange={setCode} onDone={verify} autoFocus />
      </Rise>
      <Rise d={4} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 20 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Icon name="clock" size={16} color={C.text3} />
          <Small>{left > 0 ? 'Resend in ' : 'Didn’t get it?'}</Small>
          {left > 0 ? <Mono style={{ fontSize: 14 }}>0:{String(left).padStart(2, '0')}</Mono> : null}
        </View>
        <Btn title="Resend" kind="ghost" sm disabled={left > 0} onPress={resend} />
      </Rise>
      <Rise d={5}>
        <Glass r={16} style={{ flexDirection: 'row', gap: 12, alignItems: 'center', marginTop: 28, paddingVertical: 14, paddingHorizontal: 16 }}>
          <View style={{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: C.glass2, borderWidth: 1, borderColor: C.line2 }}>
            <Icon name="arrow-right" size={16} />
          </View>
          <Text style={{ flex: 1 }}><Small>We’ll move on by ourselves once all six digits are in.</Small></Text>
        </Glass>
      </Rise>
      {error ? <View style={{ marginTop: 16 }}><ErrorText>{error}</ErrorText></View> : null}
    </Screen>
  );
}
