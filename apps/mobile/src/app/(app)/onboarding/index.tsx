import { Redirect, router } from 'expo-router';
import { useState } from 'react';

import { stepNumber } from '@/lib/flow';
import { nextStep, useMe } from '@/lib/me';
import { supabase } from '@/lib/supabase';
import { Body, Button, Card, Field, H1, Label, Screen, StepBar } from '@/ui/hop';

// Step 1 · Name. Also the entry point: people who already started are sent to their next step.
export default function NameStep() {
  const { me } = useMe();
  const [name, setName] = useState('');
  const clean = name.trim();
  // Letters (any script), spaces, hyphens and apostrophes; the database checks the same rule.
  const ok = clean.length >= 1 && clean.length <= 30 && /^\p{L}[\p{L}\p{M} '’-]*$/u.test(clean);

  if (me && (me.has_account || me.age_blocked)) {
    const step = nextStep(me);
    if (step !== 'done') return <Redirect href={`/onboarding/${step}` as never} />;
  }

  return (
    <Screen scroll top={<StepBar {...stepNumber('name')} />}
      footer={<>
        <Button title="Continue" disabled={!ok} onPress={() => router.push({ pathname: '/onboarding/birthday', params: { name: clean } })} />
        <Button title="Use another number" kind="ghost" onPress={() => supabase.auth.signOut()} />
      </>}>
      <H1>What should we call you?</H1>
      <Body>The name people see when you’re nearby.</Body>
      <Field label="First name" value={name} onChangeText={setName} autoFocus autoComplete="given-name" textContentType="givenName"
        autoCapitalize="words" maxLength={30} returnKeyType="next" accessibilityLabel="First name" />
      <Body style={{ fontSize: 14 }}>{clean && !ok ? 'Use letters only, as on your ID.' : 'Only your first name is shown.'}</Body>
      {ok ? (
        <Card style={{ marginTop: 8 }}>
          <Label>Preview</Label>
          <Body style={{ color: '#fff', fontSize: 18, fontWeight: '600' }}>{clean}</Body>
          <Body style={{ fontSize: 14 }}>Zone B · after security</Body>
        </Card>
      ) : null}
    </Screen>
  );
}
