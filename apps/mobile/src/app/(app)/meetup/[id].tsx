import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Text, View } from 'react-native';

import { listen } from '@/lib/chat';
import { acceptMeetup, cancelMeetup, meetup as getMeetup, type Meetup, type MeetupState } from '@/lib/meetups';
import { openChat, openVoucher } from '@/lib/routes';
import { hhmm } from '@/lib/time';
import { ActionRow, Avatar, BackHeader, Btn, C, Chip, ErrorText, font, Glass, Icon, Loading, Mono, Rise, Screen, Small } from '@/ui/kit';
import { ShareSheet } from '@/ui/share-sheet';
import { Flap } from '@/ui/tab-bar';
import { hmm, mmss, Ring } from '@/ui/trip-bits';

const ENDED: Partial<Record<MeetupState, string>> = { cancelled: 'Cancelled', completed: 'Done', expired: 'Lapsed' };

// Kit board "Meetup-confirmed" (FR-07.4): where and when, a countdown, the walk, open chat, cancel.
export default function MeetupScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [m, setM] = useState<Meetup | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<null | 'accept' | 'cancel'>(null);
  const [sharing, setSharing] = useState(false);

  const load = useCallback(() => { getMeetup(id).then((x) => { setM(x); setError(null); }).catch((e: Error) => setError(e.message)); }, [id]);
  useFocusEffect(useCallback(() => { Promise.resolve().then(load); }, [load]));
  // A meetup card in the chat (accepted, changed, cancelled) means this meetup changed; plain messages don't.
  const matchId = m?.match_id;
  useEffect(() => (matchId ? listen(`match:${matchId}`, { msg: (p) => { if (p.kind === 'meetup_card') load(); } }) : undefined), [matchId, load]);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/chats' as never));
  if (!m) return <Screen header={<BackHeader onBack={back} />}>{error ? <ErrorText>{error}</ErrorText> : <Loading />}</Screen>;

  const open = m.state === 'proposed' || m.state === 'confirmed';
  const net = m.intent === 'networking';
  const chat = () => openChat(m.match_id);

  function cancel() {
    Alert.alert('Cancel this meetup?', `${m!.other.first_name} will see it in your chat.`, [
      { text: 'Keep it', style: 'cancel' },
      { text: 'Cancel meetup', style: 'destructive', onPress: async () => {
        setBusy('cancel');
        try { await cancelMeetup(m!.meetup_id); load(); } catch (e) { setError((e as Error).message); }
        setBusy(null);
      } },
    ]);
  }
  async function accept() {
    setBusy('accept'); setError(null);
    try { await acceptMeetup(m!); } catch (e) { setError((e as Error).message); }
    load(); setBusy(null);
  }

  return (
    <Screen header={<BackHeader onBack={back} title={m.state === 'proposed' ? 'Meetup suggested' : m.state === 'confirmed' ? 'Meetup set' : 'Meetup'} />}
      footer={<>
        {m.state === 'confirmed' ? (
          <>
            <View style={{ alignSelf: 'center', marginBottom: 6 }}><Chip title="We’ll check in on you after 30 min" icon="bell" mono /></View>
            <Btn title="Share my meetup" icon="share" onPress={() => setSharing(true)} />
          </>
        ) : null}
        {m.state === 'proposed' && !m.mine ? <Btn title={`Accept · ${hhmm(new Date(m.starts_at))}`} onPress={accept} busy={busy === 'accept'} /> : null}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Btn title="Open chat" icon="chat" kind="glass" style={{ flex: 1 }} onPress={chat} />
          {open ? <Btn title="Cancel meetup" kind="ghost" style={{ flex: 1 }} onPress={cancel} busy={busy === 'cancel'} /> : null}
        </View>
      </>}>
      <Rise>
        <Glass strong rim r={30} style={{ padding: 18, gap: 14, marginTop: 6 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Chip title={net ? 'Networking meetup' : 'Dating meetup'} icon={net ? 'briefcase' : 'like'} />
            {m.state === 'confirmed' ? <Chip title="Confirmed" live />
              : m.state === 'proposed' ? <Chip title={m.mine ? `Waiting for ${m.other.first_name}` : 'Suggested to you'} icon="clock" outline />
              : <Chip title={ENDED[m.state] ?? m.state} outline />}
          </View>
          <Text style={{ fontFamily: font.semibold, fontSize: 24, letterSpacing: -0.4, color: '#fff' }}>{m.venue.name} · Zone {m.venue.zone_code}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ flexDirection: 'row' }}>
              <Avatar uri={m.me.photoUrl} size={36} label="You" />
              <View style={{ marginLeft: -10 }}><Avatar uri={m.other.photoUrl} size={36} label={m.other.first_name} /></View>
            </View>
            <Small>You and {m.other.first_name}</Small>
          </View>
          <View style={{ height: 1, backgroundColor: C.line1 }} />
          <View style={{ alignItems: 'center', gap: 14, paddingVertical: 24 }}>
            {open ? <Countdown startsAt={m.starts_at} /> : <Icon name={m.state === 'cancelled' ? 'close' : 'check'} size={40} color={C.text2} />}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Icon name="pin" size={14} color={C.text2} />
              <Small>{m.walk_min} min walk{m.venue.landmark ? ` · ${m.venue.landmark}` : ''}</Small>
            </View>
            <Mono style={{ fontSize: 13, color: C.text2 }}>{hhmm(new Date(m.starts_at))} – {hhmm(new Date(m.ends_by))}</Mono>
          </View>
        </Glass>
      </Rise>
      {m.voucher && m.state === 'confirmed' ? (
        <Rise d={1}>
          <Glass r={20} style={{ marginTop: 14 }}>
            <ActionRow icon="ticket" title={`Meetup perk · ${m.voucher.title}`} style={{ paddingHorizontal: 14 }}
              sub={m.voucher.state === 'redeemed' ? 'Used. Tap for the receipt.' : 'Show the code at the counter'} onPress={() => openVoucher(m.voucher!.voucher_id)} />
          </Glass>
        </Rise>
      ) : null}
      {error ? <View style={{ marginTop: 12 }}><ErrorText>{error}</ErrorText></View> : null}
      <ShareSheet visible={sharing} meetup={m} onClose={() => setSharing(false)} />
    </Screen>
  );
}

// "Starts in" ring with split-flap time. Owns its clock, so only this re-renders: every second in the
// last hour, every minute before that, and not at all once the meetup has started.
function Countdown({ startsAt }: { startsAt: string }) {
  const start = new Date(startsAt).getTime();
  const [now, setNow] = useState(() => Date.now());
  const toGo = start - now;
  useEffect(() => {
    if (toGo <= 0) return;
    const t = setTimeout(() => setNow(Date.now()), toGo < 3600_000 ? 1000 : 60_000);
    return () => clearTimeout(t);
  }, [now, toGo]);
  return (
    <Ring size={170} pct={toGo > 0 ? Math.min(1, toGo / (30 * 60_000)) : 1} stroke={4}>
      <Small>{toGo > 0 ? 'Starts in' : 'Started'}</Small>
      {toGo > 0 ? <Flap text={toGo < 3600_000 ? mmss(toGo) : hmm(toGo)} size={22} />
        : <Mono style={{ fontSize: 20, marginTop: 4 }}>{hhmm(new Date(startsAt))}</Mono>}
    </Ring>
  );
}
