import Constants from 'expo-constants';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, View } from 'react-native';

import type { Intent } from '@/lib/api';
import { useMe } from '@/lib/me';
import { setVerifiedOnly, setVisible } from '@/lib/profile';
import { openBlocked, openDeleteAccount, openDownloadData, openEditProfile, openHelp, openPrivacy } from '@/lib/routes';
import { blockedPeople } from '@/lib/safety';
import { useSettings, type NotifyKind } from '@/lib/settings';
import { supabase } from '@/lib/supabase';
import { clockText } from '@/lib/time';
import { ActionRow, BackHeader, Btn, C, ErrorText, GlassList, Label, Note, Rise, Screen, Seg, Small, Toggle } from '@/ui/kit';

const KINDS: { k: NotifyKind; title: string; sub: string }[] = [
  { k: 'likes', title: 'Likes', sub: 'Someone liked you or your prompt' },
  { k: 'matches', title: 'Matches', sub: 'You both said yes' },
  { k: 'messages', title: 'Messages', sub: 'New chat messages' },
  { k: 'meetups', title: 'Meetups', sub: 'Plans, reminders and check-ins' },
  { k: 'time', title: 'Trip time', sub: 'Before your free time ends' },
];
const name = (i: Intent) => (i === 'dating' ? 'Dating' : 'Networking');

// Kit board "Settings" (HOP-113, HOP-101 preferences). Theme and language come later (plan 10, section 3).
export default function SettingsScreen() {
  const { refresh } = useMe();
  const { settings: s, reload, save } = useSettings();
  const [blocked, setBlocked] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Settings stay current in their provider; read them only if they never loaded (e.g. right after sign-up).
  // The blocked count can change on the Blocked people screen this one opens.
  useEffect(() => { if (!s) reload().catch((e: Error) => setError(e.message)); }, [s, reload]);
  useFocusEffect(useCallback(() => { blockedPeople().then((b) => setBlocked(b.length)).catch(() => undefined); }, []));

  const run = async (job: () => Promise<unknown>) => {
    setError(null);
    try { await job(); } catch (e) { setError((e as Error).message); }
  };
  const visible = (i: Intent, v: boolean) => run(async () => { await setVisible(i, v); await Promise.all([reload(), refresh()]); });
  const verifiedOnly = (v: boolean) => run(async () => { await setVerifiedOnly(v); await reload(); });
  const logOut = () => Alert.alert('Log out?', 'You can sign in again with your phone number.', [
    { text: 'Cancel', style: 'cancel' }, { text: 'Log out', style: 'destructive', onPress: () => void supabase.auth.signOut() },
  ]);

  return (
    <Screen header={<BackHeader onBack={() => router.back()} title="Settings" />}>
      {error ? <View style={{ marginTop: 12 }}><ErrorText>{error}</ErrorText></View> : null}
      {!s ? null : (
        <>
          <Rise style={{ marginTop: 16, gap: 10 }}>
            <Label>Account</Label>
            <GlassList>
              <ActionRow title="Phone" sub={s.phone ?? 'Not set'} />
              <ActionRow title="Verification" sub={s.selfie_verified ? 'Selfie and phone' : 'Phone · selfie check comes soon'} />
            </GlassList>
          </Rise>

          <Rise d={1} style={{ marginTop: 22, gap: 10 }}>
            <Label>Discovery</Label>
            <GlassList>
              {s.profiles.map((p) => (
                <ActionRow key={p.intent} title={`Show me in ${name(p.intent)}`}
                  sub={p.visible ? 'People at your airport can find you' : 'Hidden from everyone'}
                  right={<Toggle value={p.visible} onChange={(v) => void visible(p.intent, v)} label={`Show me in ${name(p.intent)}`} />} />
              ))}
              <View style={{ paddingVertical: 12, gap: 10 }}>
                <Small>Who can see me</Small>
                <Seg label="Who can see me" value={s.verified_only ? 'verified' : 'all'} onChange={(v) => void verifiedOnly(v === 'verified')}
                  options={[{ value: 'all', label: 'Everyone in my zone' }, { value: 'verified', label: 'Verified only' }]} />
              </View>
              <ActionRow title="Preview my profile" sub="Exactly what others see"
                onPress={() => s.profiles[0] && openEditProfile(s.profiles[0].intent, 'preview')} />
              <ActionRow title="Blocked people" sub={blocked === null ? ' ' : blocked === 0 ? 'No one' : `${blocked} blocked`} onPress={openBlocked} />
            </GlassList>
          </Rise>

          <Rise d={2} style={{ marginTop: 22, gap: 10 }}>
            <Label>Notifications</Label>
            <GlassList>
              {KINDS.map(({ k, title, sub }) => (
                <ActionRow key={k} title={title} sub={sub}
                  right={<Toggle value={s.notify[k]} label={`${title} notifications`} onChange={(v) => void run(() => save({ notify: { [k]: v } }))} />} />
              ))}
            </GlassList>
            <Note icon="info">Notifications reach your phone once Hopover is installed from the App Store or Play Store.</Note>
          </Rise>

          <Rise d={3} style={{ marginTop: 22, gap: 10 }}>
            <Label>Appearance</Label>
            <GlassList>
              <ActionRow title="Reduced motion" sub="Fewer animations"
                right={<Toggle value={s.reduced_motion} label="Reduced motion" onChange={(v) => void run(() => save({ reduced_motion: v }))} />} />
              <View style={{ paddingVertical: 12, gap: 10 }}>
                <Small>Time format · boarding at {clockText(15, 10, s.time_format)}</Small>
                <Seg label="Time format" value={s.time_format} onChange={(v) => void run(() => save({ time_format: v }))}
                  options={[{ value: '24h', label: '24 h' }, { value: '12h', label: '12 h' }]} />
              </View>
            </GlassList>
            <Small>Text size follows your phone’s setting.</Small>
          </Rise>

          <Rise d={4} style={{ marginTop: 22, gap: 10 }}>
            <Label>Privacy and your data</Label>
            <GlassList>
              <ActionRow title="Privacy centre" sub="What others see, and your consents" onPress={openPrivacy} />
              <ActionRow title="Download my data" sub="A copy of everything we hold" onPress={openDownloadData} />
            </GlassList>
          </Rise>

          <Rise d={5} style={{ marginTop: 22, gap: 10 }}>
            <Label>About</Label>
            <GlassList>
              <ActionRow title="Help centre" sub="Questions and support" onPress={openHelp} />
            </GlassList>
          </Rise>

          <Btn title="Log out" kind="ghost" onPress={logOut} style={{ marginTop: 24 }} />
          <Btn title="Delete account" kind="ghost" onPress={openDeleteAccount} />
          <Small style={{ textAlign: 'center', color: C.text3, marginTop: 12 }}>Hopover {Constants.expoConfig?.version ?? '1.0.0'}</Small>
        </>
      )}
    </Screen>
  );
}
