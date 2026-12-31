import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { useAuth } from '@/lib/auth';
import { listen } from '@/lib/chat';
import { inbox, openItem, readAll, readItems, type InboxItem, type InboxKind } from '@/lib/inbox';
import { dayLabel, when } from '@/lib/time';
import { BackHeader, C, EmptyState, ErrorText, font, GlassList, IconBtn, Label, ListRow, Loading, Rise, Screen, Small, Tile, Title, type IconName } from '@/ui/kit';

const ICON: Record<InboxKind, IconName> = { like: 'like', match: 'users', message: 'chat', meetup: 'coffee', time: 'clock', perk: 'ticket' };

// Kit board "Notifications" (HOP-101): likes, matches, messages, meetups and your time, newest first.
export default function Inbox() {
  const [items, setItems] = useState<InboxItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    inbox().then((r) => { setItems(r); setError(null); }).catch((e: Error) => { setError(e.message); setItems((x) => x ?? []); });
  }, []);
  useFocusEffect(load);
  // New items while you're looking: the same hints the badges listen to.
  const uid = useAuth().session?.user.id;
  useEffect(() => (uid ? listen(`user:${uid}`, { msg: load, inbox: load }) : undefined), [uid, load]);

  const unread = (items ?? []).filter((i) => !i.is_read);
  async function allRead() {
    setItems((x) => x?.map((i) => ({ ...i, is_read: true })) ?? x);
    try { await readAll(); } catch (e) { setError((e as Error).message); load(); }
  }
  function open(item: InboxItem) {
    // The tabs count their badges again when you come back to them.
    if (!item.is_read) readItems([item.id]).catch(() => undefined);
    openItem(item);
  }

  const today = dayLabel(new Date());
  const groups = [
    { label: 'Today', rows: (items ?? []).filter((i) => dayLabel(new Date(i.created_at)) === today) },
    { label: 'Earlier', rows: (items ?? []).filter((i) => dayLabel(new Date(i.created_at)) !== today) },
  ].filter((g) => g.rows.length);

  return (
    <Screen header={<BackHeader onBack={() => router.back()}
      right={unread.length ? <IconBtn name="check" label="Mark all read" onPress={allRead} /> : undefined} />}>
      <Rise><Title parts="Notifications" /></Rise>
      <Rise d={1}><Small style={{ marginTop: 6 }}>{unread.length ? `${unread.length} new.` : 'You’re all caught up.'} Items go after a week.</Small></Rise>
      {error ? <View style={{ marginTop: 12 }}><ErrorText>{error}</ErrorText></View> : null}
      {items === null ? <Loading /> : items.length === 0 ? (
        <EmptyState title="Nothing yet"
          body="Likes, matches, messages and meetup updates show up here, and a heads-up before your free time ends." />
      ) : groups.map((g, gi) => (
        <Rise key={g.label} d={2 + gi} style={{ marginTop: 18, gap: 8 }}>
          <Label>{g.label}</Label>
          <GlassList>
            {g.rows.map((i) => <Row key={i.id} item={i} onPress={() => open(i)} />)}
          </GlassList>
        </Rise>
      ))}
    </Screen>
  );
}

// Unread is a filled dot and a filled tile; read rows keep only the outline (status by fill, not colour).
function Row({ item, onPress }: { item: InboxItem; onPress: () => void }) {
  const fresh = !item.is_read;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${fresh ? 'New. ' : ''}${item.title}. ${item.body ?? ''}`}
      onPress={onPress} style={({ pressed }) => pressed && { opacity: 0.7 }}>
      <ListRow lead={<Tile icon={ICON[item.kind]} on={fresh} size={40} />} title={item.title}
        sub={<Text numberOfLines={2} style={{ fontFamily: font.regular, fontSize: 13, color: C.text2 }}>{item.body}</Text>}
        right={
          <View style={{ alignItems: 'flex-end', gap: 6 }}>
            <Text style={{ fontFamily: font.mono, fontSize: 11, color: C.text3 }}>{when(item.created_at)}</Text>
            {fresh ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#fff' }} /> : <View style={{ height: 8 }} />}
          </View>
        } />
    </Pressable>
  );
}
