import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { Intent } from '@/lib/api';
import { likesInbox, likesSent, likeThing, type LikeRow } from '@/lib/chat';
import { useTabs } from '@/lib/tabs';
import { C, Chip, EmptyState, ErrorText, font, Glass, Icon, Label, Loading, Rise, Scene, Seg, Small, Title, Verified } from '@/ui/kit';
import { GoButton } from '@/ui/go-button';
import { useTabSpace } from '@/ui/tab-bar';

type Row = LikeRow & { intent: Intent };
const BOTH: Intent[] = ['dating', 'networking'];

// Kit boards "Likes" and "Likes-empty" (HOP-062). Dating notes stay hidden until you match, so a
// dating card says what they liked; networking cards show the intro note.
export default function Likes() {
  const { trip } = useTabs();
  const tabSpace = useTabSpace();
  const [tab, setTab] = useState<'in' | 'out'>('in');
  const [rows, setRows] = useState<{ in: Row[]; out: Row[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const live = trip?.live_intents;
  const intents = useMemo(() => live ?? BOTH, [live]);

  const load = useCallback(async () => {
    // Both lists for every live mode, tagged with the mode, newest first.
    const tag = async (fn: (i: Intent) => Promise<LikeRow[]>) =>
      (await Promise.all(intents.map(async (i) => (await fn(i)).map((r) => ({ ...r, intent: i })))))
        .flat().sort((a, b) => b.created_at.localeCompare(a.created_at));
    try {
      const [ins, outs] = await Promise.all([tag(likesInbox), tag(likesSent)]);
      setRows({ in: ins, out: outs }); setError(null);
    } catch (e) { setError((e as Error).message); setRows((r) => r ?? { in: [], out: [] }); }
  }, [intents]);
  useFocusEffect(useCallback(() => { Promise.resolve().then(load); }, [load]));

  const list = rows?.[tab] ?? [];
  return (
    <Scene>
      <SafeAreaView edges={['top']} style={{ flex: 1 }}>
        <View style={{ paddingHorizontal: 20, paddingTop: 6, gap: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 }}>
            <Title parts="Likes" />
            {trip ? <Chip title={`${trip.airport_iata} ${trip.terminal_code} · Zone ${trip.zone_code}`} live /> : null}
          </View>
          <Seg label="Likes" value={tab} onChange={setTab}
            options={[{ value: 'in', label: `Liked you${rows ? ` (${rows.in.length})` : ''}` }, { value: 'out', label: 'You liked' }]} />
        </View>
        <ScrollView contentContainerStyle={{ padding: 12, paddingTop: 14, paddingBottom: tabSpace + 10, flexGrow: 1 }}
          refreshControl={<RefreshControl tintColor="#fff" refreshing={refreshing}
            onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}>
          {error ? <View style={{ marginBottom: 12 }}><ErrorText>{error}</ErrorText></View> : null}
          {rows === null ? <Loading />
            : list.length === 0 ? <Empty tab={tab} live={!!trip} />
            : (
              <>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                  {list.map((r, i) => <Card key={r.like_id} row={r} mine={tab === 'out'} d={i} />)}
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 16 }}>
                  <Icon name="plane" size={14} color={C.text3} />
                  <Small>Likes expire when either of you leaves the airport.</Small>
                </View>
              </>
            )}
        </ScrollView>
      </SafeAreaView>
    </Scene>
  );
}

function Card({ row, mine, d }: { row: Row; mine: boolean; d: number }) {
  const net = row.intent === 'networking';
  const quote = row.note ?? (row.item.kind === 'prompt' ? row.item.answer : null);
  const thing = likeThing(row.item, row.intent);
  const what = mine ? `You liked their ${thing}` : `Liked your ${thing}`;
  return (
    <Rise d={Math.min(d, 6)} style={{ width: '48.5%' }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${row.first_name}. ${what}. Open profile`}
        onPress={() => router.push({ pathname: '/profile/[id]' as never, params: { id: row.profile_id, intent: row.intent } })}
        style={({ pressed }) => [pressed && { transform: [{ scale: 0.98 }] }]}>
        <Glass r={22} style={{ overflow: 'hidden' }}>
          <View style={{ height: 120, backgroundColor: C.glass1 }}>
            {row.photoUrl ? <Image source={{ uri: row.photoUrl }} style={{ flex: 1 }} contentFit="cover" contentPosition="top" transition={200} />
              : <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><Icon name="user" size={30} color={C.text3} /></View>}
            <View style={{ position: 'absolute', top: 10, left: 10 }}>
              <Chip title={net ? 'Networking' : 'Dating'} icon={net ? 'briefcase' : 'like'} on={!net} h={26} />
            </View>
            <LinearGradient colors={['rgba(7,8,10,0)', 'rgba(7,8,10,0.85)']} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: 10, paddingTop: 30 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Text numberOfLines={1} style={{ fontFamily: font.semibold, fontSize: 16, color: '#fff', flexShrink: 1 }}>{row.first_name}{row.age ? `, ${row.age}` : ''}</Text>
                {row.verified ? <Verified size={14} /> : null}
              </View>
            </LinearGradient>
          </View>
          <View style={{ padding: 12, gap: 6 }}>
            <Label>{what}</Label>
            {quote ? <Text numberOfLines={3} style={{ fontFamily: font.medium, fontSize: 13, color: '#fff' }}>“{quote}”</Text> : null}
            <View style={{ marginTop: 2 }}>
              {row.leaving_soon ? <Chip title="Leaving soon" icon="clock" outline h={24} /> : <Chip title={row.expires_label} mono h={24} />}
            </View>
          </View>
        </Glass>
      </Pressable>
    </Rise>
  );
}

function Empty({ tab, live }: { tab: 'in' | 'out'; live: boolean }) {
  return (
    <EmptyState title={tab === 'in' ? 'No likes' : 'Nothing sent'} accent="yet"
      body={!live ? 'Check in at the airport to see who likes you on this trip.'
        : tab === 'in' ? 'Nobody has liked you on this trip so far. That’s normal in the first few minutes after check-in.'
        : 'People you like on this trip show up here until they like you back or one of you leaves.'}
      art={(
        <View style={{ width: 84, height: 84, borderRadius: 42, borderWidth: 1, borderColor: C.line2, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: C.glass2, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="like" size={22} />
          </View>
        </View>
      )}>
      <GoButton live={live} />
    </EmptyState>
  );
}
