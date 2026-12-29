import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { stepOf } from '@/lib/flow';
import { nextStep, useMe } from '@/lib/me';
import { supabase } from '@/lib/supabase';
import { Body, Btn, C, Field, font, Glass, Halo, Icon, Label, Note, Rise, Screen, SilverText, StepHeader, Title } from '@/ui/kit';

const NAME_OK = /^\p{L}[\p{L}\p{M} '’-]*$/u;

// Step 1 · kit board "Name". Also the entry point: people who already started are sent to their next step.
export default function NameStep() {
  const { me } = useMe();
  const [name, setName] = useState('');
  const clean = name.trim();
  // Letters in any script, spaces, hyphens and apostrophes; the database checks the same rule.
  const ok = clean.length >= 1 && clean.length <= 30 && NAME_OK.test(clean);

  if (me && (me.has_account || me.age_blocked)) {
    const step = nextStep(me);
    if (step !== 'done') return <Redirect href={`/onboarding/${step}` as never} />;
  }

  return (
    <Screen header={<StepHeader step={stepOf('name')} />}
      footer={<>
        <Btn title="Continue" disabled={!ok} onPress={() => router.push({ pathname: '/onboarding/birthday', params: { name: clean } })} />
        <Btn title="Use another number" kind="ghost" onPress={() => supabase.auth.signOut()} />
      </>}>
      <Rise style={{ marginTop: 32 }}><Title parts="What should we call you?" /></Rise>
      <Rise d={1}><Body style={{ marginTop: 10 }}>The name people see when you’re nearby.</Body></Rise>
      <Rise d={2} style={{ marginTop: 32 }}>
        <Field label="First name" value={name} onChangeText={setName} autoFocus autoComplete="given-name" textContentType="givenName"
          autoCapitalize="words" maxLength={30} big accessibilityLabel="First name" placeholder="Your first name"
          hint={<Note icon={clean && !ok ? 'info' : 'eye'}>{clean && !ok ? 'Use letters only, as on your ID.' : 'Only your first name is shown.'}</Note>} />
      </Rise>
      <View style={{ flex: 1, minHeight: 200, alignItems: 'center', justifyContent: 'center' }}>
        <Rise d={4} style={{ width: '100%', maxWidth: 280, alignItems: 'center', justifyContent: 'center' }}>
          <Halo size={400} opacity={0.08} />
          <Glass rim r={24} style={{ width: '100%', padding: 16, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <View style={{ width: 56, height: 56, borderRadius: 28, borderWidth: 1.5, borderColor: '#fff', alignItems: 'center', justifyContent: 'center', backgroundColor: C.glass2 }}>
              <Icon name="user" size={24} color={C.text2} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Label>Preview</Label>
              {clean ? <SilverText style={{ fontFamily: font.serifItalic, fontSize: 26, lineHeight: 30, marginTop: 4 }}>{clean}</SilverText>
                : <Text style={{ fontFamily: font.semibold, fontSize: 22, color: C.text3, marginTop: 4 }}>Your name</Text>}
              <Label style={{ marginTop: 6 }}>Zone B · after security</Label>
            </View>
          </Glass>
        </Rise>
      </View>
    </Screen>
  );
}
