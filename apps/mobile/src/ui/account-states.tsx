import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { closedAccount, resumeAccount, type Closed } from '@/lib/account';
import { useMe } from '@/lib/me';
import { supabase } from '@/lib/supabase';
import { shortDate } from '@/lib/time';
import { Body, Btn, ErrorText, GlassList, Label, ListRow, Rise, Screen, Small, Tile, Title } from './kit';

/** A paused account sees only this: come back, or sign out. */
export function PausedAccount() {
  const { me, refresh } = useMe();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const name = me && me.has_account ? me.first_name : '';
  async function back() {
    setBusy(true); setError(null);
    try { await resumeAccount(); await refresh(); } catch (e) { setError((e as Error).message); setBusy(false); }
  }
  return (
    <Screen footer={<><Btn title="Turn my account back on" busy={busy} onPress={back} />
      <Btn title="Sign out" kind="ghost" onPress={() => void supabase.auth.signOut()} /></>}>
      <Rise style={{ marginTop: 60, alignItems: 'center', gap: 16 }}>
        <Tile icon="eye-off" size={64} />
        <Title parts={`Paused, ${name || 'traveller'}`} style={{ textAlign: 'center' }} />
        <Body style={{ textAlign: 'center' }}>Your profiles are hidden and no one new can find you. Your matches and chats are kept for when you come back.</Body>
      </Rise>
      {error ? <View style={{ marginTop: 16 }}><ErrorText>{error}</ErrorText></View> : null}
    </Screen>
  );
}

/** Kit board "Account-deleted": shown to a closed account until it is erased. */
export function ClosedAccount() {
  const { me } = useMe();
  const [c, setC] = useState<(Closed & { closed_at: string }) | null>(null);
  useEffect(() => { closedAccount().then(setC).catch(() => undefined); }, []);
  const name = me && me.has_account ? me.first_name : '';
  const day = (iso: string | null | undefined, withYear = true) => (iso ? shortDate(new Date(iso), withYear) : '…');
  return (
    <Screen footer={<Btn title="Start fresh" onPress={() => void supabase.auth.signOut()} />}>
      <Rise style={{ marginTop: 40, gap: 10 }}>
        <Title parts={['Safe travels, ', { silver: name || 'traveller' }]} />
        <Body>Your account is closed. Thanks for making airports a little friendlier.</Body>
      </Rise>
      <Rise d={1} style={{ marginTop: 24, gap: 10 }}>
        <Label>What happens next</Label>
        <GlassList>
          <ListRow lead={<Tile icon="eye-off" size={36} on />} title="Profiles hidden" sub={c ? `Today · ${day(c.closed_at, false)}` : ' '} />
          <ListRow lead={<Tile icon="trash" size={36} />} title="Your data will be erased within 30 days" sub={c ? `By ${day(c.erase_by)}` : ' '} />
          {c?.reports_kept_until ? <ListRow lead={<Tile icon="shield" size={36} />} title="Safety reports erased" sub={`By ${day(c.reports_kept_until)}`} /> : null}
        </GlassList>
        <Small>Signing in again before then shows this page; it doesn’t reopen the account.</Small>
      </Rise>
    </Screen>
  );
}

/** A suspended or banned account sees only this. Suspensions end on their own after 7 days. */
export function RestrictedAccount() {
  const { me } = useMe();
  const banned = me && me.has_account && me.state === 'banned';
  return (
    <Screen footer={<Btn title="Sign out" kind="glass" onPress={() => void supabase.auth.signOut()} />}>
      <Rise style={{ marginTop: 60, gap: 14 }}>
        <Tile icon="shield-alert" size={64} />
        <Title parts={banned ? 'This account is closed' : 'Your account is on hold'} />
        <Body>{banned
          ? 'It broke Hopover’s house rules, so it can’t be used again. If you think this is a mistake, contact Hopover support.'
          : 'Our safety team suspended it for 7 days after a report. It turns back on by itself when the time is up.'}</Body>
      </Rise>
    </Screen>
  );
}
