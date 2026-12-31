import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, View } from 'react-native';

import { meetupOptions, nextOpening, proposeMeetup, type Meetup, type Place } from '@/lib/meetups';
import { clockAt } from '@/lib/time';

import { Btn, C, Check, ErrorText, font, IconBtn, Label, Note, SheetFrame, Small, Tile, type IconName } from './kit';

const WHEN = [{ min: 0, label: 'Now' }, { min: 15, label: 'In 15 min' }, { min: 30, label: 'In 30 min' }];

/** Icon for a kind of place. */
export const placeIcon = (category: string): IconName =>
  category === 'cafe' ? 'coffee' : category === 'retail' ? 'tag' : category === 'restaurant' || category === 'bar' ? 'receipt' : 'pin';

/** Kit board "Meetup-propose": public places that fit both trips, then a start time that fits the place. */
export function MeetupSheet({ visible, match, onClose, onSent }: {
  visible: boolean; match: string; onClose: () => void; onSent: (m: Meetup) => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      {visible ? <Sheet match={match} onClose={onClose} onSent={onSent} /> : null}
    </Modal>
  );
}

function noPlaceReason(o: Awaited<ReturnType<typeof nextOpening>>): string | null {
  if (!o) return null;
  if (o.open_now) return 'Some places are open, but none fits both of your trips. For example, the meetup has to end 10 minutes before the first of you leaves.';
  return o.opens_at ? `Places here are closed now. The first opens at ${clockAt(o.opens_at, o.tz)}.` : 'Places here are closed now.';
}

function Sheet({ match, onClose, onSent }: { match: string; onClose: () => void; onSent: (m: Meetup) => void }) {
  const [places, setPlaces] = useState<Place[] | null>(null);
  const [pick, setPick] = useState<string | null>(null);
  const [when, setWhen] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [why, setWhy] = useState<string | null>(null);

  useEffect(() => {
    meetupOptions(match).then((list) => {
      setPlaces(list);
      // Nothing fits: say whether it's opening hours or the trips' time that rules places out.
      if (!list.length) nextOpening(match).then((o) => setWhy(noPlaceReason(o))).catch(() => undefined);
      const first = list[0];
      if (first) { setPick(first.venue_id); setWhen(first.slots.includes(15) ? 15 : first.slots[0] ?? null); }
    }).catch((e: Error) => { setError(e.message); setPlaces([]); });
  }, [match]);

  const place = places?.find((p) => p.venue_id === pick);
  const choose = (p: Place) => { setPick(p.venue_id); if (when === null || !p.slots.includes(when)) setWhen(p.slots[0] ?? null); };
  const zones = [...new Set((places ?? []).map((p) => p.zone_code))];

  async function send() {
    if (!place || when === null) return;
    setBusy(true); setError(null);
    try { onSent(await proposeMeetup(match, place.venue_id, when)); }
    catch (e) { setError((e as Error).message); setBusy(false); }
  }

  return (
    <SheetFrame onClose={onClose} style={{ maxHeight: '85%' }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' }}>
          <View style={{ flex: 1 }}>
            <Text accessibilityRole="header" style={{ fontFamily: font.semibold, fontSize: 20, color: '#fff' }}>Suggest a meetup</Text>
            <Small style={{ marginTop: 2 }}>{zones.length ? `Public places in Zone ${zones.join(', ')}, after security` : 'Public places after security'}</Small>
          </View>
          <IconBtn name="close" label="Close" onPress={onClose} />
        </View>

        {places === null ? <ActivityIndicator color="#fff" style={{ marginVertical: 30 }} />
          : places.length === 0 ? (
            <Note icon="clock">{why ?? 'No place fits both of your trips right now. Places must be open, and the meetup has to end 10 minutes before the first of you leaves.'}</Note>
          ) : (
            <>
              <Label>Where</Label>
              <ScrollView style={{ maxHeight: 260 }} contentContainerStyle={{ gap: 8 }}>
                {places.map((p) => {
                  const on = p.venue_id === pick;
                  return (
                    <Pressable key={p.venue_id} accessibilityRole="radio" accessibilityState={{ selected: on }}
                      accessibilityLabel={`${p.name}, ${p.walk_min} minute walk${p.open_now ? ', open' : ''}${p.offer ? `, offer: ${p.offer}` : ''}`} onPress={() => choose(p)}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: 18, borderWidth: 1,
                        borderColor: on ? 'rgba(255,255,255,0.7)' : C.line2, backgroundColor: on ? C.glass2 : C.glass1 }}>
                        <Tile icon={placeIcon(p.category)} on={on} size={40} />
                        <View style={{ flex: 1 }}>
                          <Text style={{ fontFamily: font.semibold, fontSize: 15, color: '#fff' }}>{p.name}</Text>
                          <Small>{p.walk_min} min walk · {p.seating_note ?? (p.open_now ? 'Open' : 'Opens soon')}{p.landmark ? ` · ${p.landmark}` : ''}</Small>
                          {p.offer ? <Small style={{ color: '#fff', marginTop: 2 }}>Offer · {p.offer}</Small> : null}
                        </View>
                        <Check on={on} size={24} />
                      </View>
                    </Pressable>
                  );
                })}
              </ScrollView>
              <Label>When</Label>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {WHEN.map((w) => {
                  const fits = !!place?.slots.includes(w.min);
                  const on = when === w.min;
                  return (
                    <Pressable key={w.min} accessibilityRole="radio" accessibilityState={{ selected: on, disabled: !fits }} disabled={!fits}
                      onPress={() => setWhen(w.min)}
                      style={{ flex: 1, height: 44, borderRadius: 999, alignItems: 'center', justifyContent: 'center', opacity: fits ? 1 : 0.35,
                        backgroundColor: on ? '#fff' : C.glass1, borderWidth: 1, borderColor: on ? '#fff' : C.line2 }}>
                      <Text style={{ fontFamily: font.mono, fontSize: 13, color: on ? '#000' : C.text1 }}>{w.label}</Text>
                    </Pressable>
                  );
                })}
              </View>
              <Note icon="shield">Only public places inside security. Tell a friend where you’re going.</Note>
            </>
          )}
        {error ? <ErrorText>{error}</ErrorText> : null}
        {places?.length ? <Btn title="Send suggestion" iconRight="arrow-right" onPress={send} busy={busy} disabled={!place || when === null} /> : null}
    </SheetFrame>
  );
}
