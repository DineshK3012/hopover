import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';

import { pauseAccount, requestDeletion, type LeaveReason } from '@/lib/account';
import { useMe } from '@/lib/me';
import { BackHeader, Body, Btn, C, Check, ErrorText, Field, font, Glass, GlassList, Label, ListRow, Rise, Screen, Small, Title } from '@/ui/kit';

const REASONS: { v: LeaveReason; label: string }[] = [
  { v: 'met_someone', label: 'Met someone' }, { v: 'not_enough_people', label: 'Not enough people at my airports' },
  { v: 'too_many_notifications', label: 'Too many notifications' }, { v: 'privacy', label: 'Privacy concerns' },
  { v: 'not_travelling', label: 'Not travelling for a while' }, { v: 'other', label: 'Something else' },
];
const DELETED = ['Profiles, photos and prompts', 'Matches, likes and chats', 'Trips, check-ins and meetups', 'Selfie and phone verification'];

// Kit boards "Delete-account" (step 1: why, or pause instead) and "Delete-confirm" (step 2: type DELETE).
// After deleting, the app shows "Account-deleted" (ui/account-states.tsx), because the account is now closed.
export default function DeleteAccount() {
  const { refresh } = useMe();
  const [step, setStep] = useState<1 | 2>(1);
  const [reason, setReason] = useState<LeaveReason | null>(null);
  const [details, setDetails] = useState('');
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (job: () => Promise<unknown>) => {
    setBusy(true); setError(null);
    try { await job(); await refresh(); } catch (e) { setError((e as Error).message); setBusy(false); }
  };
  const pause = () => Alert.alert('Pause your account?', 'Your profiles go hidden and your trip ends. Matches and chats stay until you come back.', [
    { text: 'Cancel', style: 'cancel' }, { text: 'Pause', onPress: () => void run(pauseAccount) },
  ]);

  if (step === 1) {
    return (
      <Screen header={<BackHeader onBack={() => router.back()} title="Delete account" />}
        footer={<Btn title="Continue to delete" kind="glass" disabled={!reason} onPress={() => setStep(2)} />}>
        <Rise style={{ marginTop: 16, gap: 8 }}>
          <Small>Step 1 of 2</Small>
          <Title parts={['Before you ', 'go']} />
          <Body>Why are you leaving? It helps us make Hopover better.</Body>
        </Rise>
        <Rise d={1} style={{ marginTop: 20 }}>
          <Glass rim r={20} style={{ padding: 16, gap: 10 }}>
            <Text style={{ fontFamily: font.semibold, fontSize: 16, color: '#fff' }}>Pause my account instead</Text>
            <Small>Your profiles go hidden. Matches and chats stay safe until you come back.</Small>
            <Btn title="Pause account" kind="glass" sm busy={busy} onPress={pause} style={{ alignSelf: 'flex-start' }} />
          </Glass>
        </Rise>
        <Rise d={2} style={{ marginTop: 22, gap: 10 }}>
          <Label>Main reason</Label>
          <GlassList>
            {REASONS.map((r) => (
              <Pressable key={r.v} accessibilityRole="radio" accessibilityState={{ checked: reason === r.v }} onPress={() => setReason(r.v)}>
                <ListRow title={r.label} right={<Check on={reason === r.v} size={24} />} />
              </Pressable>
            ))}
          </GlassList>
          <Field label="Anything else? (optional)" value={details} onChangeText={setDetails} maxLength={500} multiline
            style={{ minHeight: 80, textAlignVertical: 'top', paddingTop: 14 }} />
        </Rise>
        {error ? <View style={{ marginTop: 12 }}><ErrorText>{error}</ErrorText></View> : null}
      </Screen>
    );
  }

  return (
    <Screen header={<BackHeader onBack={() => setStep(1)} title="Confirm account deletion" />}
      footer={<>
        <Btn title="Delete my account" disabled={typed.trim().toUpperCase() !== 'DELETE'} busy={busy}
          onPress={() => reason && void run(() => requestDeletion(reason, details.trim()))} />
        <Btn title="Cancel" kind="ghost" onPress={() => router.back()} />
      </>}>
      <Rise style={{ marginTop: 16, gap: 8 }}>
        <Small>Step 2 of 2</Small>
        <Title parts={['Delete for ', 'good?']} />
        <Body>This can’t be undone. Both your Dating and Networking profiles go.</Body>
      </Rise>
      <Rise d={1} style={{ marginTop: 20, gap: 10 }}>
        <Label>What we delete</Label>
        <GlassList>{DELETED.map((t) => <ListRow key={t} title={t} />)}</GlassList>
      </Rise>
      <Rise d={2} style={{ marginTop: 20, gap: 10 }}>
        <Label>What we keep, and why</Label>
        <Glass r={20} style={{ padding: 16 }}>
          <Small style={{ color: C.text1 }}>Safety reports you made or received, for 180 days, to keep other travellers safe and as Indian law requires. Then they’re erased.</Small>
        </Glass>
      </Rise>
      <Rise d={3} style={{ marginTop: 20 }}>
        <Field label="Type DELETE to confirm" value={typed} onChangeText={setTyped} autoCapitalize="characters" autoCorrect={false} mono />
      </Rise>
      {error ? <View style={{ marginTop: 12 }}><ErrorText>{error}</ErrorText></View> : null}
    </Screen>
  );
}
