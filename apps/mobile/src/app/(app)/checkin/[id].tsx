import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Keyboard, Linking, Pressable, ScrollView, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { meetup as getMeetup, meetupCheckin, type Meetup, type Outcome } from '@/lib/meetups';
import { Avatar, Btn, C, Chip, ErrorText, Field, font, Icon, IconBtn, Label, Loading, Note, Rise, Screen, Small, Title, type IconName } from '@/ui/kit';

const OUTCOMES: { value: Outcome; label: string; icon: IconName }[] = [
  { value: 'great', label: 'Great', icon: 'like' },
  { value: 'fine', label: 'It was fine', icon: 'check' },
  { value: 'unsafe', label: 'I felt unsafe', icon: 'shield-alert' },
];

// Kit board "Meetup-checkin" (HOP-083). "I felt unsafe" goes straight to the safety team.
export default function Checkin() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [m, setM] = useState<Meetup | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [rating, setRating] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<Outcome | null>(null);
  const [openedAt] = useState(() => Date.now());
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);

  useEffect(() => {
    getMeetup(id).then(setM).catch((e: Error) => setError(e.message));
  }, [id]);
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

  async function send() {
    if (!outcome) return;
    setBusy(true); setError(null);
    try { await meetupCheckin(id, outcome, rating, note); setSent(outcome); }
    catch (e) { setError((e as Error).message); }
    setBusy(false);
  }

  if (!m) return <Screen>{error ? <ErrorText>{error}</ErrorText> : <Loading />}</Screen>;

  if (sent) {
    const unsafe = sent === 'unsafe';
    return (
      <Screen footer={<>
        {unsafe ? <Btn title="Call 112" icon="alert-circle" kind="danger" onPress={() => Linking.openURL('tel:112')} /> : null}
        <Btn title="Done" onPress={close} />
      </>}>
        <Rise style={{ marginTop: 60, gap: 12 }}>
          <Title parts={unsafe ? ['We’re ', { silver: 'on it' }] : ['Thanks for ', { silver: 'telling us' }]} />
          <Small>{unsafe
            ? 'Our safety team will look at this within the hour. If you’re in danger right now, call 112 or go to an airport help desk.'
            : 'It helps keep meetups safe for everyone.'}</Small>
        </Rise>
      </Screen>
    );
  }

  const ago = Math.max(0, Math.round((openedAt - new Date(m.starts_at).getTime()) / 60_000));
  return (
    <Screen scrollRef={scroll} header={<>
        <Chip title="Safety check-in" live />
        <View style={{ flex: 1 }} />
        <IconBtn name="close" label="Not now" onPress={close} />
      </>}
      footer={<Btn title="Send check-in" onPress={send} busy={busy} disabled={!outcome} />}>
      <Rise style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 10 }}>
        <View style={{ flexDirection: 'row' }}>
          <Avatar uri={m.me.photoUrl} size={44} label="You" />
          <View style={{ marginLeft: -12 }}><Avatar uri={m.other.photoUrl} size={44} label={m.other.first_name} /></View>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: font.semibold, fontSize: 28, color: '#fff', letterSpacing: -0.5 }}>
            How did it <Text style={{ fontFamily: font.serifItalic, fontSize: 30, color: C.text2 }}>go?</Text>
          </Text>
          <Small>{m.other.first_name} · {m.venue.name} · {ago} min ago</Small>
        </View>
      </Rise>
      <Rise d={1} style={{ marginTop: 22, gap: 10 }}>
        <Label>Pick one</Label>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {OUTCOMES.map((o) => {
            const on = outcome === o.value;
            const unsafe = o.value === 'unsafe';
            return (
              <Pressable key={o.value} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => setOutcome(o.value)}
                style={{ flex: 1, minHeight: 84, borderRadius: 18, alignItems: 'center', justifyContent: 'center', gap: 8,
                  backgroundColor: on ? '#fff' : C.glass1, borderWidth: unsafe && !on ? 1.5 : 1,
                  borderStyle: unsafe && !on ? 'dashed' : 'solid', borderColor: on ? '#fff' : unsafe ? 'rgba(255,255,255,0.5)' : C.line2 }}>
                <Icon name={o.icon} size={20} color={on ? '#000' : '#fff'} />
                <Text style={{ fontFamily: font.medium, fontSize: 13, color: on ? '#000' : '#fff' }}>{o.label}</Text>
              </Pressable>
            );
          })}
        </View>
        {outcome === 'unsafe' ? <Note icon="shield">This goes to our safety team straight away. {m.other.first_name} isn’t told.</Note> : null}
      </Rise>
      <Rise d={2} style={{ marginTop: 22, gap: 10 }}>
        <Label>Rate the meetup (optional)</Label>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {[1, 2, 3, 4, 5].map((n) => (
            <Pressable key={n} accessibilityRole="button" accessibilityLabel={`${n} star${n > 1 ? 's' : ''}`} accessibilityState={{ selected: rating === n }}
              hitSlop={6} onPress={() => setRating(rating === n ? null : n)}>
              <Star on={rating !== null && n <= rating} />
            </Pressable>
          ))}
        </View>
      </Rise>
      <Rise d={3} style={{ marginTop: 22 }}>
        <Field label="Anything to add? (optional)" placeholder="Only our safety team sees this" value={note} onChangeText={setNote}
          multiline maxLength={1000} style={{ minHeight: 96, textAlignVertical: 'top' }}
          onFocus={() => {
            // the screen shrinks once the keyboard is up; then bring the note into view
            const sub = Keyboard.addListener('keyboardDidShow', () => { sub.remove(); scroll.current?.scrollToEnd({ animated: true }); });
            setTimeout(() => sub.remove(), 1500);
          }} />
      </Rise>
      {error ? <View style={{ marginTop: 12 }}><ErrorText>{error}</ErrorText></View> : null}
    </Screen>
  );
}

// Filled when chosen, outlined when not (status by fill, never by colour).
function Star({ on }: { on: boolean }) {
  return (
    <Svg width={30} height={30} viewBox="0 0 24 24">
      <Path d="M12 3.2l2.6 5.5 6 .8-4.4 4.2 1.1 6-5.3-2.9-5.3 2.9 1.1-6L3.4 9.5l6-.8z" fill={on ? '#fff' : 'none'}
        stroke="#fff" strokeWidth={1.5} strokeLinejoin="round" />
    </Svg>
  );
}
