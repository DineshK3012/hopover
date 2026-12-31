import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { myVouchers, perks as getPerks, type Perk, type Voucher } from '@/lib/perks';
import { openPerk, openVoucher } from '@/lib/routes';
import { ActionRow, BackHeader, Body, Chip, EmptyState, ErrorText, GlassList, Label, Loading, Rise, Screen, Title, useBack, type IconName } from '@/ui/kit';

type Filter = 'all' | 'cafe' | 'lounge' | 'retail' | 'meetup';
const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'All' }, { value: 'cafe', label: 'Cafés' }, { value: 'lounge', label: 'Lounges' },
  { value: 'retail', label: 'Shops' }, { value: 'meetup', label: 'With a meetup' },
];
const ICON: Record<string, IconName> = { cafe: 'coffee', restaurant: 'coffee', bar: 'coffee', lounge: 'ticket', retail: 'tag' };
const matches = (p: Perk, f: Filter) => f === 'all' || (f === 'meetup' ? p.kind === 'meetup' : p.category === f);

// Kit board "Perks" (HOP-120): offers at open places on your side of security, meetup offers first.
export default function Perks() {
  const [list, setList] = useState<Perk[] | null>(null);
  const [mine, setMine] = useState<Voucher[]>([]);
  const [filter, setFilter] = useState<Filter>('all');
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(useCallback(() => {
    Promise.all([getPerks(), myVouchers()])
      .then(([p, v]) => { setList(p); setMine(v.filter((x) => x.state === 'issued')); setError(null); })
      .catch((e: Error) => setError(e.message));
  }, []));

  const back = useBack('/');
  if (!list) return <Screen header={<BackHeader onBack={back} />}>{error ? <ErrorText>{error}</ErrorText> : <Loading />}</Screen>;
  const shown = list.filter((p) => matches(p, filter));

  return (
    <Screen header={<BackHeader onBack={back} />}>
      <Rise><Title parts="Perks nearby" /></Rise>
      <Rise d={1}><Body style={{ marginTop: 8 }}>Offers from places on your side of security. Show the code at the counter.</Body></Rise>

      {mine.length ? (
        <Rise d={1} style={{ marginTop: 20, gap: 8 }}>
          <Label>Ready to use</Label>
          <GlassList>
            {mine.map((v) => (
              <ActionRow key={v.voucher_id} icon="ticket" title={v.title} sub={`${v.venue.name} · Zone ${v.venue.zone_code}`}
                onPress={() => openVoucher(v.voucher_id)} />
            ))}
          </GlassList>
        </Rise>
      ) : null}

      {list.length ? (
        <>
          <Rise d={2}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 20, marginHorizontal: -20 }}
              contentContainerStyle={{ gap: 8, paddingHorizontal: 20 }}>
              {FILTERS.map((f) => <Chip key={f.value} title={f.label} on={filter === f.value} h={36} onPress={() => setFilter(f.value)} />)}
            </ScrollView>
          </Rise>
          <Rise d={3} style={{ marginTop: 14 }}>
            {shown.length ? (
              <GlassList>
                {shown.map((p) => (
                  <ActionRow key={`${p.offer_id}:${p.venue_id}`} icon={ICON[p.category] ?? 'tag'} title={p.title}
                    sub={`${p.venue_name} · ${p.walk_min} min walk · Zone ${p.zone_code}`}
                    right={p.voucher_id ? <Chip title="Yours" icon="check" on /> : p.kind === 'meetup' ? <Chip title="Meetup" icon="coffee" outline />
                      : p.featured ? <Chip title="Featured" outline /> : undefined}
                    onPress={() => openPerk(p.offer_id, p.venue_id)} />
                ))}
              </GlassList>
            ) : <Body>Nothing in this group right now.</Body>}
          </Rise>
          <Rise d={4}>
            <Label style={{ marginTop: 16 }}>Places never see your name, photo or why you’re here. Hopover may earn a small fee when you use an offer.</Label>
          </Rise>
        </>
      ) : (
        <View style={{ flex: 1, minHeight: 320 }}>
          <EmptyState title="No perks here right now" body="Places add offers during the day, so look again later. A meetup at a partner place can come with its own perk." />
        </View>
      )}
      {error ? <View style={{ marginTop: 12 }}><ErrorText>{error}</ErrorText></View> : null}
    </Screen>
  );
}
