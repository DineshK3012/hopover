import * as Location from 'expo-location';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, Text, View } from 'react-native';

import type { Intent, MySession } from '@/lib/api';
import { discover, pass, reverify, type DeckCard, type LikeTarget } from '@/lib/discovery';
import { INTENT, INTENTS } from '@/lib/intents';

import { Btn, C, Chip, EmptyState, ErrorText, font, Glass, Icon, IconBtn, Label, Mono, Rise, Scene, Seg, Small, Toast, Verified } from './kit';
import { InboxBell } from './inbox-bell';
import { LikeSheet } from './like-sheet';
import { ModeSheet } from './mode-sheet';
import { useTabSpace } from './tab-bar';
import { hmm, LeavingSoon } from './trip-bits';

const STALE_MS = 12 * 60_000;   // re-check location well before the deck's 20-minute limit

/**
 * Kit board "Here" (and "Here-networking", "Empty-here", "Hide-me-active"): one traveller at a time,
 * pass or like. Tapping the card opens the full profile.
 */
export function Here({ trip, leftMs, onHide, onEnd, onReload, busy }: {
  trip: MySession; leftMs: number; onHide: (hidden: boolean) => void; onEnd: () => void; onReload: () => void; busy: boolean;
}) {
  const tabSpace = useTabSpace();
  const [picked, setIntent] = useState<Intent>(trip.live_intents.includes('dating') ? 'dating' : 'networking');
  // A mode can leave the trip (Show me turned off in Settings), so fall back to one that's still live.
  const intent: Intent = trip.live_intents.includes(picked) ? picked : (trip.live_intents[0] ?? picked);
  const [cards, setCards] = useState<DeckCard[] | null>(null);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [liking, setLiking] = useState<LikeTarget | null>(null);
  const [modes, setModes] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const hideToast = useCallback(() => setToast(null), []);

  // Refs, so the deck loads on focus or a mode change only (onEnd is a new function every render).
  const endRef = useRef(onEnd);
  const checkedAt = useRef(new Date(trip.verified_at).getTime());
  useEffect(() => { endRef.current = onEnd; });

  const load = useCallback(async (which: Intent) => {
    try {
      if (Date.now() - checkedAt.current > STALE_MS) {
        await keepFresh(() => endRef.current());
        checkedAt.current = Date.now();
      }
      const list = await discover(which);
      setCards(list); setTotal(list.length); setError(null);
    } catch (e) { setError((e as Error).message); setCards([]); }
  }, []);

  // Runs on focus (which includes the first show), when the mode changes and when you appear again.
  // While hidden there's no deck: the server only lists people for visible trips.
  const hidden = trip.hidden;
  useFocusEffect(useCallback(() => { if (!hidden) Promise.resolve().then(() => load(intent)); }, [load, intent, hidden]));

  const card = cards?.[0];
  const next = () => setCards((c) => (c ? c.slice(1) : c));
  const other: Intent = intent === 'dating' ? 'networking' : 'dating';
  const switchTo = (i: Intent) => { setCards(null); setIntent(i); };

  async function onPass() {
    if (!card) return;
    next();
    try { await pass(card.profile_id); } catch (e) { setError((e as Error).message); }
  }

  return (
    <Scene>
      <View style={{ flex: 1, paddingTop: 56, paddingHorizontal: 12, paddingBottom: tabSpace, gap: 10 }}>
        <TripBar trip={trip} leftMs={leftMs} onHide={() => onHide(!trip.hidden)} onModes={() => setModes(true)} busy={busy} />
        <LeavingSoon leftMs={leftMs} until={new Date(trip.free_until)} />
        {trip.live_intents.length > 1 ? (
          <Seg label="Mode" value={intent} onChange={switchTo}
            options={INTENTS.map((i) => ({ value: i, label: INTENT[i].title }))} />
        ) : null}

        <View style={{ flex: 1, minHeight: 0 }}>
          {trip.hidden ? <Hidden onShow={() => onHide(false)} busy={busy} />
            : cards === null ? <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color="#fff" /></View>
            : card ? <Card key={card.profile_id} card={card} intent={intent} index={total - cards.length + 1} total={total} />
            : <Empty zone={trip.zone_code} leftMs={leftMs} other={other}
                onOther={() => (trip.live_intents.includes(other) ? switchTo(other) : setModes(true))}
                onRefresh={() => { setCards(null); void load(intent); }} />}
        </View>
        {error && !trip.hidden ? <ErrorText>{error}</ErrorText> : null}

        {card && !trip.hidden ? (
          <Rise d={2} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <IconBtn name="close" label={`Pass on ${card.first_name}`} size={52} onPress={onPass} />
            <Glass r={18} style={{ flex: 1, flexDirection: 'row', paddingVertical: 8, paddingHorizontal: 14, justifyContent: 'space-around' }}>
              <Stat k="Free" v={card.free_label.replace(' min', 'm').replace(' h', 'h')} />
              <Stat k="Zone" v={card.zone_code} />
              <Stat k="Overlap" v={`${Math.max(5, Math.round(card.overlap_min / 5) * 5)}m`} />
            </Glass>
            <IconBtn name={intent === 'networking' ? 'send' : 'like'} label={intent === 'networking' ? `Connect with ${card.first_name}` : `Like ${card.first_name}`}
              solid size={52} onPress={() => setLiking({ kind: 'profile' })} />
          </Rise>
        ) : null}
      </View>

      {card ? (
        <LikeSheet to={card.profile_id} name={card.first_name} intent={intent} target={liking} onClose={() => setLiking(null)}
          onSent={(matchId) => {
            setLiking(null); next();
            if (!matchId) setToast(intent === 'networking' ? 'Request sent' : 'Like sent');
            if (matchId) router.push({ pathname: '/match' as never, params: { match: matchId, name: card.first_name, photo: card.photo ?? '', intent, zone: card.zone_code } });
          }} />
      ) : null}
      <ModeSheet visible={modes} live={trip.live_intents} onClose={() => setModes(false)}
        onChanged={(live) => {
          setModes(false); onReload();
          // A mode just turned on is the one you wanted to see; a paused one falls back by itself.
          const added = live.find((i) => !trip.live_intents.includes(i));
          if (added) switchTo(added);
        }} />
      {toast ? <Toast text={toast} onHide={hideToast} /> : null}
    </Scene>
  );
}

// Re-checks the location so the deck keeps working; offers to end the trip if you've left.
async function keepFresh(onEnd: () => void) {
  const perm = await Location.getForegroundPermissionsAsync();
  if (perm.status !== 'granted') return;
  const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
  const ok = await reverify({ lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: Math.round(pos.coords.accuracy ?? 999) });
  if (!ok) {
    Alert.alert('Have you left the terminal?', 'Your location is outside the airport now. End this trip?', [
      { text: 'Not now', style: 'cancel' },
      { text: 'End trip', style: 'destructive', onPress: onEnd },
    ]);
  }
}

function TripBar({ trip, leftMs, onHide, onModes, busy }: { trip: MySession; leftMs: number; onHide: () => void; onModes: () => void; busy: boolean }) {
  return (
    <Glass strong rim r={999} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 6, paddingLeft: 6 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Trip pass, ${hmm(leftMs)} left`} onPress={() => router.push('/trip' as never)}
        style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: C.glass2, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="plane" size={16} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={{ fontFamily: font.semibold, fontSize: 14, color: '#fff' }}>{trip.airport_iata} {trip.terminal_code} · Zone {trip.zone_code}</Text>
          <Mono style={{ fontSize: 12, color: C.text2 }}>{trip.hidden ? 'hidden · ' : ''}{hmm(leftMs)} left</Mono>
        </View>
      </Pressable>
      <InboxBell size={36} />
      <IconBtn name="sliders" label={`Modes on this trip: ${trip.live_intents.map((i) => INTENT[i].title).join(' and ')}`} size={36} onPress={onModes} />
      <IconBtn name={trip.hidden ? 'eye' : 'eye-off'} label={busy ? 'Working' : trip.hidden ? 'Appear again' : 'Hide me'} size={36} onPress={onHide} />
    </Glass>
  );
}

function Card({ card, intent, index, total }: { card: DeckCard; intent: Intent; index: number; total: number }) {
  const sub = intent === 'networking' ? [card.role_title, card.industry].filter(Boolean).join(' · ') : card.headline;
  return (
    <Rise style={{ flex: 1 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Open ${card.first_name}’s profile`} style={{ flex: 1 }}
        onPress={() => router.push({ pathname: '/profile/[id]' as never, params: { id: card.profile_id, intent } })}>
        <View style={{ flex: 1, borderRadius: 30, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255,255,255,0.22)', backgroundColor: C.glass1 }}>
          {card.photo ? <Image source={{ uri: card.photo }} style={{ flex: 1 }} contentFit="cover" contentPosition="top" transition={200} />
            : <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><Icon name="user" size={48} color={C.text3} /></View>}
          <View style={{ position: 'absolute', top: 14, left: 14 }}><Chip title={`${index} of ${total} here now`} live /></View>
          <LinearGradient colors={['rgba(7,8,10,0)', 'rgba(7,8,10,0.6)', 'rgba(7,8,10,0.92)']} locations={[0, 0.4, 1]}
            style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: 16, paddingTop: 90, gap: 10 }}>
            <View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={{ fontFamily: font.semibold, fontSize: 28, letterSpacing: -0.6, color: '#fff' }}>{card.first_name}{card.age ? `, ${card.age}` : ''}</Text>
                {card.verified ? <Verified size={20} /> : null}
              </View>
              {sub ? <Small style={{ color: C.text1, marginTop: 2 }}>{sub}</Small> : null}
            </View>
            {card.prompt_label && card.prompt_answer ? (
              <Glass r={16} style={{ paddingVertical: 10, paddingHorizontal: 12 }}>
                <Label>{card.prompt_label}</Label>
                <Text numberOfLines={2} style={{ fontFamily: font.medium, fontSize: 15, color: '#fff', marginTop: 2 }}>{card.prompt_answer}</Text>
              </Glass>
            ) : null}
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Label style={{ fontFamily: font.mono, textTransform: 'uppercase', letterSpacing: 1, fontSize: 10 }}>Your free time overlaps</Label>
              <Mono style={{ fontSize: 13 }}>~{Math.max(5, Math.round(card.overlap_min / 5) * 5)} min</Mono>
            </View>
          </LinearGradient>
        </View>
      </Pressable>
    </Rise>
  );
}

function Stat({ k, v }: { k: string; v: string }) {
  return (
    <View style={{ alignItems: 'center' }}>
      <Label style={{ fontFamily: font.mono, textTransform: 'uppercase', letterSpacing: 1, fontSize: 10 }}>{k}</Label>
      <Mono style={{ fontSize: 14, marginTop: 2 }}>{v}</Mono>
    </View>
  );
}

// Kit board "Empty-here": where you stand, then the two things you can do about it.
function Empty({ zone, leftMs, other, onOther, onRefresh }: {
  zone: string; leftMs: number; other: Intent; onOther: () => void; onRefresh: () => void;
}) {
  return (
    <EmptyState title={`You’ve seen everyone around Zone ${zone}`}
      body={`New travellers check in all the time. You have ${hmm(leftMs)} left, so look again in a few minutes.`}>
      <Btn title="Look again" icon="refresh" sm onPress={onRefresh} />
      <Btn title={`Try ${INTENT[other].title}`} icon={INTENT[other].icon} kind="glass" sm onPress={onOther} />
    </EmptyState>
  );
}

function Hidden({ onShow, busy }: { onShow: () => void; busy: boolean }) {
  return (
    <Glass r={30} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 10 }}>
      <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: C.glass2, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="eye-off" size={24} />
      </View>
      <Text style={{ fontFamily: font.semibold, fontSize: 24, color: '#fff' }}>You’re hidden</Text>
      <Small style={{ textAlign: 'center' }}>No one new can see you, and you can’t browse while hidden.</Small>
      <Btn title="Appear again" icon="eye" onPress={onShow} busy={busy} sm style={{ marginTop: 6 }} />
    </Glass>
  );
}
