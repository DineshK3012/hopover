import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState, type ReactNode } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/lib/auth';
import { cardLine, chats, listen, when, type ChatRow } from '@/lib/chat';
import { useTabs } from '@/lib/tabs';
import { Avatar, Btn, C, EmptyState, ErrorText, font, Glass, Icon, Label, Loading, Mono, Rise, Scene, Title } from '@/ui/kit';
import { GoButton } from '@/ui/go-button';
import { useTabSpace } from '@/ui/tab-bar';

// Kit boards "Chats" and "Chats-empty" (HOP-071): this trip's chats first, then earlier trips,
// which stay readable but locked.
export default function Chats() {
  const { trip } = useTabs();
  const tabSpace = useTabSpace();
  const uid = useAuth().session?.user.id;
  const [rows, setRows] = useState<ChatRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try { setRows(await chats()); setError(null); }
    catch (e) { setError((e as Error).message); setRows((r) => r ?? []); }
  }, []);
  // While the list is in front, a new message anywhere moves its chat to the top and bumps its count.
  useFocusEffect(useCallback(() => {
    Promise.resolve().then(load);
    return uid ? listen(`user:${uid}`, { msg: () => void load() }) : undefined;
  }, [uid, load]));

  const now = rows ? rows.filter((r) => r.this_trip) : [];
  const before = rows ? rows.filter((r) => !r.this_trip) : [];
  return (
    <Scene>
      <SafeAreaView edges={['top']} style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44, paddingHorizontal: 20, paddingTop: 6 }}>
          <Title parts="Chats" />
          {trip ? <Mono style={{ fontSize: 12, color: C.text2 }}>{trip.airport_iata} {trip.terminal_code}</Mono> : null}
        </View>
        <ScrollView contentContainerStyle={{ paddingHorizontal: 12, paddingTop: 12, paddingBottom: tabSpace + 10, flexGrow: 1 }}
          refreshControl={<RefreshControl tintColor="#fff" refreshing={refreshing}
            onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}>
          {error ? <View style={{ marginBottom: 12 }}><ErrorText>{error}</ErrorText></View> : null}
          {rows === null ? <Loading />
            : rows.length === 0 ? <Empty live={!!trip} />
            : (
              <>
                {now.length ? <Section title="This trip" right={trip ? `Zone ${trip.zone_code}` : undefined}>{now.map((r, i) => <Row key={r.match_id} row={r} d={i} />)}</Section> : null}
                {before.length ? <Section title="Earlier trips">{before.map((r, i) => <Row key={r.match_id} row={r} d={now.length + i} earlier />)}</Section> : null}
              </>
            )}
        </ScrollView>
      </SafeAreaView>
    </Scene>
  );
}

function Section({ title, right, children }: { title: string; right?: string; children: ReactNode }) {
  return (
    <View style={{ marginBottom: 18 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 8, marginBottom: 6 }}>
        <Label>{title}</Label>
        {right ? <Mono style={{ fontSize: 12, color: C.text3 }}>{right}</Mono> : null}
      </View>
      {children}
    </View>
  );
}

function Row({ row, d, earlier }: { row: ChatRow; d: number; earlier?: boolean }) {
  const preview = row.last_body
    ? row.last_kind === 'text'
      ? `${row.last_mine ? 'You: ' : ''}${row.last_body}`
      : cardLine(row.last_mine ? 'You' : row.first_name, row.last_body)
    : row.open ? `New match. Say hi to ${row.first_name}` : 'No messages';
  const right = earlier ? `${row.airport ?? ''} · ${when(row.last_at)}` : !row.open ? 'Ended' : row.free_label ?? when(row.last_at);
  const unread = row.unread > 0;
  return (
    <Rise d={Math.min(d, 6)}>
      <Pressable accessibilityRole="button"
        accessibilityLabel={`${row.first_name}, ${row.intent}. ${preview}.${unread ? ` ${row.unread} unread.` : ''}${row.open ? '' : ' Chat ended.'}`}
        onPress={() => router.push({ pathname: '/chat/[id]' as never, params: { id: row.match_id } })}
        style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 8, borderRadius: 18 },
          pressed && { backgroundColor: C.glass1 }]}>
        <View style={{ opacity: earlier ? 0.75 : 1, borderRadius: 26, borderWidth: unread ? 1.5 : 0, borderColor: '#fff', padding: unread ? 1 : 2.5 }}>
          <Avatar uri={row.photoUrl} size={46} ring={!earlier} />
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text numberOfLines={1} style={{ fontFamily: font.semibold, fontSize: 16, color: earlier ? C.text2 : '#fff', flexShrink: 1 }}>{row.first_name}</Text>
            <Icon name={row.intent === 'networking' ? 'briefcase' : 'like'} size={13} color={C.text3} />
          </View>
          <Text numberOfLines={1} style={{ fontFamily: unread ? font.medium : font.regular, fontSize: 14, color: unread ? '#fff' : C.text3 }}>{preview}</Text>
        </View>
        <View style={{ alignItems: 'flex-end', gap: 6 }}>
          <Mono style={{ fontSize: 12, color: C.text3 }}>{right}</Mono>
          {unread ? (
            <View style={{ minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontFamily: font.semibold, fontSize: 12, color: '#000' }}>{row.unread > 99 ? '99+' : row.unread}</Text>
            </View>
          ) : null}
        </View>
      </Pressable>
    </Rise>
  );
}

function Empty({ live }: { live: boolean }) {
  return (
    <EmptyState title="Matches show up" accent="here" body="When you both like each other, you can chat until one of you boards."
      art={(
        <Glass r={18} style={{ width: 150, padding: 14, gap: 12 }}>
          {[0, 1].map((i) => (
            <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: C.glass3 }} />
              <View style={{ flex: 1, gap: 5 }}>
                <View style={{ height: 5, width: '80%', borderRadius: 3, backgroundColor: C.glass3 }} />
                <View style={{ height: 5, width: '55%', borderRadius: 3, backgroundColor: C.glass2 }} />
              </View>
            </View>
          ))}
        </Glass>
      )}>
      <GoButton live={live} />
      {live ? <Btn title="Check your likes" kind="ghost" sm onPress={() => router.navigate('/likes' as never)} /> : null}
    </EmptyState>
  );
}
