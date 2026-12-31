import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { claimOffer, limits, perks, type Perk } from '@/lib/perks';
import { openVoucher } from '@/lib/routes';
import { shortDate } from '@/lib/time';
import { BackHeader, Body, Btn, C, Chip, ErrorText, Fact, font, Glass, Icon, Label, Loading, Rise, Screen, Small, useBack } from '@/ui/kit';

const STEPS = {
  traveller: ['Tap Get offer. Your code is ready for up to 2 hours.', 'Show it at the counter. Staff scan it or type it in.', 'Pay as usual, with the offer taken off your bill.'],
  meetup: ['Suggest this place for a meetup in one of your chats.', 'When you both confirm, you both see one shared code.', 'Show it at the counter and pay as usual, with the offer taken off.'],
};

// Kit board "Perk-detail" (HOP-120): what the offer is, where, its limits, and how it works.
export default function PerkDetail() {
  const { offer, venue } = useLocalSearchParams<{ offer: string; venue: string }>();
  const [p, setP] = useState<Perk | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    perks().then((l) => setP(l.find((x) => x.offer_id === offer && x.venue_id === venue) ?? null)).catch((e: Error) => setError(e.message));
  }, [offer, venue]);

  const back = useBack('/perks');
  if (!p) {
    return (
      <Screen header={<BackHeader onBack={back} />}>
        {error ? <ErrorText>{error}</ErrorText> : p === null ? <Body>This offer has ended or run out.</Body> : <Loading />}
      </Screen>
    );
  }

  async function get() {
    setBusy(true); setError(null);
    try { openVoucher(await claimOffer(p!)); } catch (e) { setError((e as Error).message); }
    setBusy(false);
  }
  const small = limits(p);

  return (
    <Screen header={<BackHeader onBack={back} />}
      footer={p.kind === 'traveller'
        ? (p.voucher_id ? <Btn title="Show my code" icon="ticket" onPress={() => openVoucher(p.voucher_id!)} />
          : <Btn title="Get offer" onPress={get} busy={busy} disabled={p.left_for_you < 1} />)
        : <Btn title="Suggest it for a meetup" icon="chat" onPress={() => router.navigate('/chats' as never)} />}>
      <Rise>
        <Glass strong rim r={30} style={{ padding: 18, gap: 14, marginTop: 6 }}>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {p.kind === 'meetup' ? <Chip title="Meetup perk" icon="coffee" /> : null}
            {p.featured ? <Chip title="Featured" outline /> : null}
            {p.funded_by === 'hopover' ? <Chip title="From Hopover" outline /> : null}
          </View>
          <View>
            <Text style={{ fontFamily: font.semibold, fontSize: 20, color: '#fff' }}>{p.venue_name}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}>
              <Icon name="pin" size={14} color={C.text2} />
              <Small>{p.walk_min} min walk · Zone {p.zone_code}{p.landmark ? ` · ${p.landmark}` : ''}</Small>
            </View>
          </View>
          <Text style={{ fontFamily: font.semibold, fontSize: 32, letterSpacing: -0.8, color: '#fff' }}>{p.title}</Text>
          {small ? <Small>{small[0]!.toUpperCase() + small.slice(1)}</Small> : null}
          <View style={{ height: 1, backgroundColor: C.line1 }} />
          <Fact k="Runs until" v={shortDate(new Date(p.valid_until))} />
          <Fact k={p.kind === 'meetup' ? 'Limit' : 'Left for you'} v={p.kind === 'meetup' ? 'One per meetup' : String(p.left_for_you)} />
          {p.terms ? <Small style={{ color: C.text2 }}>{p.terms}</Small> : null}
        </Glass>
      </Rise>
      <Rise d={1} style={{ marginTop: 22, gap: 12 }}>
        <Label>How it works</Label>
        {STEPS[p.kind].map((t, i) => (
          <View key={i} style={{ flexDirection: 'row', gap: 14, alignItems: 'flex-start' }}>
            <Text style={{ fontFamily: font.mono, fontSize: 13, color: C.text3, width: 14, marginTop: 2 }}>{i + 1}</Text>
            <Body style={{ flex: 1 }}>{t}</Body>
          </View>
        ))}
      </Rise>
      {error ? <View style={{ marginTop: 12 }}><ErrorText>{error}</ErrorText></View> : null}
    </Screen>
  );
}
