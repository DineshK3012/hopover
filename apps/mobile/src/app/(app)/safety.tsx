import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { mySession, setHidden, type MySession } from '@/lib/api';
import { dial, numbersFor } from '@/lib/emergency';
import { nextMeetup, type Meetup } from '@/lib/meetups';
import { openBlocked, openEmergency } from '@/lib/routes';
import { blockedPeople } from '@/lib/safety';
import { ActionRow, BackHeader, C, ErrorText, font, Glass, GlassList, Icon, Label, Rise, Screen, Seg, Small, Tile, Toggle } from '@/ui/kit';
import { ShareSheet } from '@/ui/share-sheet';

type When = 'before' | 'during' | 'after';
const TIPS: Record<When, { title: string; body: string }[]> = {
  before: [
    { title: 'Chat in the app first', body: 'Keep your number and socials private until you’re ready.' },
    { title: 'Pick a public place', body: 'Meetups are only at public spots inside security.' },
    { title: 'Tell a friend', body: 'Share your meetup so someone knows where you are.' },
  ],
  during: [
    { title: 'Stay where people are', body: 'Don’t follow anyone to a quiet area or out of the terminal.' },
    { title: 'Keep your things close', body: 'Watch your drink, bag, passport and boarding pass.' },
    { title: 'Leave whenever you want', body: 'You owe no one more time. Your flight is a fine reason.' },
  ],
  after: [
    { title: 'Check in with us', body: 'We ask how it went. “I felt unsafe” reaches our team at once.' },
    { title: 'Report anything wrong', body: 'From the chat or their profile. They’re never told it was you.' },
    { title: 'Block if you want', body: 'They won’t see you again, on any trip.' },
  ],
};

// Kit board "Safety-centre" (rest of HOP-092). The helplines are in the app, so they show offline.
export default function SafetyCentre() {
  const nums = numbersFor();
  const [when, setWhen] = useState<When>('before');
  const [trip, setTrip] = useState<MySession | null>(null);
  const [meetup, setMeetup] = useState<Meetup | null>(null);
  const [blocked, setBlocked] = useState<number | null>(null);
  const [sharing, setSharing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    mySession().then(setTrip).catch(() => undefined);
    nextMeetup().then(setMeetup).catch(() => undefined);
  }, []);
  // the count can change on the Blocked people screen this one opens
  useFocusEffect(useCallback(() => { blockedPeople().then((b) => setBlocked(b.length)).catch(() => undefined); }, []));

  async function hide(v: boolean) {
    if (!trip) return;
    const before = trip;
    setError(null); setTrip({ ...trip, hidden: v });      // the switch moves at once; undone if it fails
    try { await setHidden(v); } catch (e) { setTrip(before); setError((e as Error).message); }
  }

  return (
    <Screen header={<BackHeader onBack={() => router.back()} title="Safety centre" />}>
      <Rise style={{ flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 6 }}>
        <Tile icon="shield-check" size={52} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: font.semibold, fontSize: 24, letterSpacing: -0.5, color: '#fff' }}>
            Meet <Text style={{ fontFamily: font.serifItalic, fontSize: 26, color: C.text2 }}>safely</Text>, every trip
          </Text>
          <Small>Public places inside security. Help is one tap away.</Small>
        </View>
      </Rise>

      <Rise d={1} style={{ marginTop: 22, gap: 10 }}>
        <Label>Tips</Label>
        <Seg label="When" value={when} onChange={setWhen}
          options={[{ value: 'before', label: 'Before' }, { value: 'during', label: 'During' }, { value: 'after', label: 'After' }]} />
        <View style={{ gap: 8 }}>
          {TIPS[when].map((t) => (
            <Glass key={t.title} r={18} style={{ padding: 14, gap: 4 }}>
              <Text style={{ fontFamily: font.semibold, fontSize: 15, color: '#fff' }}>{t.title}</Text>
              <Small>{t.body}</Small>
            </Glass>
          ))}
        </View>
      </Rise>

      <Rise d={2} style={{ marginTop: 22, gap: 10 }}>
        <Label>Tools</Label>
        <GlassList>
          <ActionRow icon="eye-off" title="Hide me" sub={trip ? (trip.hidden ? 'Hidden from discovery' : `Visible in Zone ${trip.zone_code}`) : 'When you’re checked in'}
            right={<Toggle value={!!trip?.hidden} onChange={hide} label="Hide me" disabled={!trip} />} />
          <ActionRow icon="share" title="Share my meetup" sub={meetup ? `${meetup.venue.name} with ${meetup.other.first_name}` : 'When you have a confirmed meetup'}
            onPress={meetup ? () => setSharing(true) : undefined} />
          <ActionRow icon="alert-circle" title={`Emergency ${nums.emergency}`} sub="Hold to call, and the nearest police desk" onPress={openEmergency} />
          <ActionRow icon="block" title="Blocked people" sub={blocked === null ? ' ' : blocked === 0 ? 'No one' : `${blocked} blocked`} onPress={openBlocked} />
        </GlassList>
        {error ? <ErrorText>{error}</ErrorText> : null}
      </Rise>

      <Rise d={3} style={{ marginTop: 18 }}>
        <Glass r={16} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, flexWrap: 'wrap' }}>
          <Icon name="info" size={16} color={C.text2} />
          <Small>Helplines in {nums.country}, free any time:</Small>
          {nums.helplines.map((h) => (
            <Pressable key={h.name} accessibilityRole="link" accessibilityLabel={`Call ${h.name} helpline ${h.number}`} onPress={() => dial(h.number)}>
              <Small style={{ color: '#fff', textDecorationLine: 'underline' }}>{h.name} {h.number}</Small>
            </Pressable>
          ))}
        </Glass>
      </Rise>
      {meetup ? <ShareSheet visible={sharing} meetup={meetup} onClose={() => setSharing(false)} /> : null}
    </Screen>
  );
}
