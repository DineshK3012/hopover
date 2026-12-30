import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { likeThing, openers, type ChatHeader, type Message } from '@/lib/chat';
import { dayLabel, hhmm } from '@/lib/time';
import { myPhotos } from '@/lib/onboarding';
import { useThread, type Pending } from '@/lib/use-thread';
import { BlockSheet } from '@/ui/block-sheet';
import { openMeetup } from '@/lib/routes';
import { MeetupBar, MeetupCard } from '@/ui/meetup-card';
import { MeetupSheet } from '@/ui/meetup-sheet';
import { Avatar, C, Chip, ErrorText, font, Glass, Icon, IconBtn, Label, Loading, Mono, Note, Rise, Scene, Small, Verified } from '@/ui/kit';

// Kit boards "Chat-thread" and "Chat-new-match" (HOP-070, part of HOP-063).
export default function Chat() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { header, messages, pending, theirRead, error, write, retry, meetup, refreshMeetup, showMeetup } = useThread(id);
  const [text, setText] = useState('');
  const [blocking, setBlocking] = useState(false);
  const [suggesting, setSuggesting] = useState(false);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/chats' as never));

  if (!header || messages === null) {
    return (
      <Scene>
        <SafeAreaView style={{ flex: 1 }}>
          <View style={{ paddingHorizontal: 16, paddingTop: 6 }}><IconBtn name="chev-left" label="Back" onPress={back} /></View>
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
            {error ? <ErrorText>{error}</ErrorText> : <Loading />}
          </View>
        </SafeAreaView>
      </Scene>
    );
  }

  const empty = messages.length === 0 && pending.length === 0;
  const lastMine = [...messages].reverse().find((m) => m.mine);
  const send = (body: string) => { write(body); setText(''); };

  return (
    <Scene>
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <Top header={header} onBack={back} onSafety={() => setBlocking(true)}
            onMeetup={header.open ? () => (meetup?.state === 'confirmed' ? openMeetup(meetup.meetup_id) : setSuggesting(true)) : undefined} />
          {empty ? <NewMatch header={header} onPick={setText} />
            : (
              <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 12, paddingVertical: 12, gap: 6 }}
                onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: false })} keyboardDismissMode="interactive">
                <MatchedOn header={header} />
                <Day iso={messages[0]?.created_at ?? pending[0]!.created_at} />
                {messages.map((m, i) => (m.kind === 'meetup_card'
                  ? <MeetupCard key={m.seq} m={m} current={meetup} name={header.first_name} onChange={() => setSuggesting(true)} onRefresh={refreshMeetup} />
                  : <Bubble key={m.seq} m={m} stamp={stampAfter(messages, i)}
                      seen={m === lastMine && pending.length === 0 ? (theirRead >= m.seq ? 'Seen' : 'Sent') : null} />
                ))}
                {pending.map((p) => <PendingBubble key={p.client_id} p={p} onRetry={header.open ? () => void retry(p) : undefined} />)}
              </ScrollView>
            )}
          {error ? <View style={{ paddingHorizontal: 12, paddingBottom: 6 }}><ErrorText>{error}</ErrorText></View> : null}
          {header.open && !empty ? <MeetupBar current={meetup} onSuggest={() => setSuggesting(true)} /> : null}
          {header.open ? <Composer value={text} onChange={setText} onSend={send} name={empty ? header.first_name : undefined} />
            : (
              <Glass r={20} style={{ marginHorizontal: 12, marginBottom: 8, padding: 14 }}>
                <Note icon="lock">This chat has ended because one of your trips ended. You can still read it.</Note>
              </Glass>
            )}
        </KeyboardAvoidingView>
      </SafeAreaView>
      <MeetupSheet visible={suggesting} match={id} onClose={() => setSuggesting(false)}
        onSent={(m) => { setSuggesting(false); showMeetup(m); }} />
      <BlockSheet visible={blocking} profileId={header.profile_id} name={header.first_name} photo={header.photoUrl}
        onClose={() => setBlocking(false)} onBlocked={() => { setBlocking(false); router.replace('/chats' as never); }} />
    </Scene>
  );
}

function Top({ header, onBack, onSafety, onMeetup }: { header: ChatHeader; onBack: () => void; onSafety: () => void; onMeetup?: () => void }) {
  const net = header.intent === 'networking';
  const sub = [net ? 'Networking' : 'Dating', header.open ? (header.free_label ? `${header.free_label} left` : null) : 'ended'].filter(Boolean).join(' · ');
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingTop: 6, paddingBottom: 10 }}>
      <IconBtn name="chev-left" label="Back" onPress={onBack} />
      <Pressable accessibilityRole="button" accessibilityLabel={`${header.first_name}’s profile`} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }}
        disabled={!header.open} onPress={() => router.push({ pathname: '/profile/[id]' as never, params: { id: header.profile_id, intent: header.intent } })}>
        <Avatar uri={header.photoUrl} size={38} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text numberOfLines={1} style={{ fontFamily: font.semibold, fontSize: 16, color: '#fff', flexShrink: 1 }}>{header.first_name}</Text>
            {header.verified ? <Verified size={15} /> : null}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <Icon name={net ? 'briefcase' : 'like'} size={12} color={C.text3} />
            <Mono style={{ fontSize: 12, color: C.text3 }}>{sub}</Mono>
          </View>
        </View>
      </Pressable>
      {onMeetup ? <IconBtn name="coffee" label="Meetup" onPress={onMeetup} /> : null}
      <IconBtn name="shield" label={`Safety: block ${header.first_name}`} onPress={onSafety} />
    </View>
  );
}

// "You matched on" card: what you liked of theirs, or what they liked of yours.
function MatchedOn({ header }: { header: ChatHeader }) {
  const like = header.likes.find((l) => l.mine && l.item.kind === 'prompt') ?? header.likes.find((l) => l.item.kind === 'prompt') ?? header.likes[0];
  if (!like) return null;
  const quote = like.item.kind === 'prompt' ? like.item.answer : like.note;
  const whose = like.mine ? `${header.first_name}’s ${likeThing(like.item, header.intent)}` : `your ${likeThing(like.item, header.intent)}`;
  return (
    <Glass r={18} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, marginBottom: 8 }}>
      <Icon name="chat" size={18} color={C.text2} />
      <View style={{ flex: 1 }}>
        <Small>You matched on</Small>
        <Text numberOfLines={2} style={{ fontSize: 14, color: '#fff' }}>
          {quote ? <Text style={{ fontFamily: font.serifItalic, fontSize: 16 }}>“{quote}” </Text> : null}
          <Text style={{ fontFamily: font.regular }}>{whose}</Text>
        </Text>
      </View>
    </Glass>
  );
}

function Day({ iso }: { iso: string }) {
  const d = new Date(iso);
  const label = `${dayLabel(d)} · ${hhmm(d)}`;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 8, paddingHorizontal: 40 }}>
      <View style={{ flex: 1, height: 1, backgroundColor: C.line1 }} />
      <Mono style={{ fontSize: 11, color: C.text3 }}>{label}</Mono>
      <View style={{ flex: 1, height: 1, backgroundColor: C.line1 }} />
    </View>
  );
}

// A time under a message when the next one is from the other side or more than 5 minutes later.
function stampAfter(list: Message[], i: number): string | null {
  const m = list[i]!; const n = list[i + 1];
  if (n && n.mine === m.mine && new Date(n.created_at).getTime() - new Date(m.created_at).getTime() < 5 * 60_000) return null;
  return hhmm(new Date(m.created_at));
}

function Bubble({ m, stamp, seen }: { m: Message; stamp: string | null; seen: 'Seen' | 'Sent' | null }) {
  const body = m.body ?? '';
  return (
    <View style={{ alignItems: m.mine ? 'flex-end' : 'flex-start' }}>
      <View accessible accessibilityLabel={`${m.mine ? 'You' : 'They'}: ${body}`}
        style={{ maxWidth: '78%', paddingVertical: 10, paddingHorizontal: 14, borderRadius: 18,
          backgroundColor: m.mine ? '#fff' : C.glass2, borderWidth: m.mine ? 0 : 1, borderColor: C.line2,
          borderBottomRightRadius: m.mine ? 6 : 18, borderBottomLeftRadius: m.mine ? 18 : 6 }}>
        <Text style={{ fontFamily: font.regular, fontSize: 15, lineHeight: 21, color: m.mine ? '#000' : '#fff' }}>{body}</Text>
      </View>
      {stamp || seen ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4, marginBottom: 4, paddingHorizontal: 4 }}>
          {seen ? <Icon name="check" size={12} color={C.text3} /> : null}
          <Mono style={{ fontSize: 11, color: C.text3 }}>{[seen, stamp].filter(Boolean).join(' · ')}</Mono>
        </View>
      ) : null}
    </View>
  );
}

// Waiting for the server: faded while sending; dashed once it failed or got no answer.
function PendingBubble({ p, onRetry }: { p: Pending; onRetry?: () => void }) {
  const failed = p.status !== 'sending';
  const note = p.status === 'offline' ? 'Waiting for connection · Tap to retry' : onRetry ? 'Not sent · Tap to retry' : 'Not sent';
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`You: ${p.body}. ${failed ? note : 'Sending'}`}
      disabled={!failed || !onRetry} onPress={onRetry} style={{ alignItems: 'flex-end' }}>
      <View style={{ maxWidth: '78%', paddingVertical: 10, paddingHorizontal: 14, borderRadius: 18, borderBottomRightRadius: 6,
        backgroundColor: failed ? 'transparent' : 'rgba(255,255,255,0.6)', borderWidth: failed ? 1.5 : 0, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.6)' }}>
        <Text style={{ fontFamily: font.regular, fontSize: 15, lineHeight: 21, color: failed ? '#fff' : '#000' }}>{p.body}</Text>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4, paddingHorizontal: 4 }}>
        {failed ? <Icon name={onRetry ? 'refresh' : 'alert-circle'} size={12} color="#fff" /> : <ActivityIndicator size="small" color={C.text3} style={{ transform: [{ scale: 0.6 }] }} />}
        <Mono style={{ fontSize: 11, color: failed ? '#fff' : C.text3 }}>{failed ? note : 'Sending'}</Mono>
      </View>
    </Pressable>
  );
}

// No messages yet: both faces, time together, what you each liked, and three ways to start.
function NewMatch({ header, onPick }: { header: ChatHeader; onPick: (t: string) => void }) {
  const [mine, setMine] = useState<string | undefined>();
  useEffect(() => { myPhotos(header.intent).then((p) => setMine(p[0]?.url)).catch(() => undefined); }, [header.intent]);
  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 12, paddingBottom: 12, justifyContent: 'flex-end', gap: 14 }}
      keyboardShouldPersistTaps="handled">
      <Rise style={{ alignItems: 'center', gap: 10, flex: 1, justifyContent: 'center' }}>
        <View style={{ flexDirection: 'row' }}>
          <Avatar uri={mine} size={52} />
          <View style={{ marginLeft: -12 }}><Avatar uri={header.photoUrl} size={52} /></View>
        </View>
        <Text style={{ fontFamily: font.semibold, fontSize: 22, color: '#fff' }}>
          You and {header.first_name} <Text style={{ fontFamily: font.serifItalic, fontSize: 24, color: C.text2 }}>{header.intent === 'networking' ? 'connected' : 'matched'}</Text>
        </Text>
        {header.together_min != null && header.zone_code
          ? <Chip title={`~${Math.max(5, Math.round(header.together_min / 5) * 5)} min together in Zone ${header.zone_code}`} icon="clock" mono style={{ alignSelf: 'center' }} /> : null}
      </Rise>
      {header.likes.length ? (
        <Rise d={1}>
          <Glass r={20} style={{ paddingHorizontal: 14 }}>
            {header.likes.map((l, i) => {
              const thing = likeThing(l.item, header.intent);
              const quote = l.mine ? (l.item.kind === 'prompt' ? l.item.answer : l.note) : (l.note ?? (l.item.kind === 'prompt' ? l.item.answer : null));
              const title = l.mine ? `You liked ${header.first_name}’s ${thing}` : `${header.first_name} liked your ${thing}${l.note ? ', and wrote' : ''}`;
              return (
                <View key={i} style={{ paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderColor: C.line1, gap: 3 }}>
                  <Small>{title}</Small>
                  {quote ? <Text style={{ fontFamily: font.medium, fontSize: 15, color: '#fff' }}>“{quote}”</Text> : null}
                </View>
              );
            })}
          </Glass>
        </Rise>
      ) : null}
      {header.open ? (
        <Rise d={2} style={{ gap: 8 }}>
          <Label>Start with</Label>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {openers(header).map((o) => <Chip key={o} title={o} h={36} onPress={() => onPick(o)} />)}
          </View>
        </Rise>
      ) : null}
    </ScrollView>
  );
}

function Composer({ value, onChange, onSend, name }: { value: string; onChange: (t: string) => void; onSend: (t: string) => void; name?: string }) {
  const can = value.trim().length > 0;
  return (
    <View style={{ paddingHorizontal: 12, paddingTop: 6, paddingBottom: 8 }}>
      <Glass r={26} style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, padding: 6, paddingLeft: 16 }}>
        <TextInput value={value} onChangeText={onChange} placeholder={name ? `Say hi to ${name}` : 'Message'} placeholderTextColor={C.text3}
          selectionColor="#fff" multiline maxLength={2000} accessibilityLabel="Message"
          style={{ flex: 1, minHeight: 40, maxHeight: 120, paddingTop: 10, paddingBottom: 10, fontFamily: font.regular, fontSize: 16, color: '#fff' }} />
        <Pressable accessibilityRole="button" accessibilityLabel="Send" accessibilityState={{ disabled: !can }} disabled={!can}
          onPress={() => onSend(value)}
          style={({ pressed }) => [{ width: 40, height: 40, borderRadius: 20, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', opacity: can ? 1 : 0.35 },
            pressed && { transform: [{ scale: 0.92 }] }]}>
          <Icon name="arrow-up" size={20} color="#000" />
        </Pressable>
      </Glass>
    </View>
  );
}
