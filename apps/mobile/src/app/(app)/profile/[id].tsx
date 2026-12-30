import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';

import type { Intent } from '@/lib/api';
import { openReport } from '@/lib/routes';
import { pass, profileCard, type LikeTarget, type ProfileCard } from '@/lib/discovery';
import { BlockSheet } from '@/ui/block-sheet';
import { Btn, C, Chip, ErrorText, font, Glass, Icon, IconBtn, Label, LiveDot, Mono, Rise, Scene, Small, Verified } from '@/ui/kit';
import { LikeSheet } from '@/ui/like-sheet';

// Kit boards "Profile-detail" and "Profile-detail-networking": the hero photo, then prompts and photos
// in turn, each with its own like. Report (HOP-091) comes later; Block is here.
export default function ProfileDetail() {
  const { id, intent } = useLocalSearchParams<{ id: string; intent: Intent }>();
  const { width } = useWindowDimensions();
  const [card, setCard] = useState<ProfileCard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [liking, setLiking] = useState<LikeTarget | null>(null);
  const [blocking, setBlocking] = useState(false);

  useEffect(() => { profileCard(id).then(setCard).catch((e: Error) => setError(e.message)); }, [id]);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));
  if (!card) {
    return (
      <Scene>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 16 }}>
          {error ? <><ErrorText>{error}</ErrorText><Btn title="Back" kind="glass" onPress={back} /></> : <ActivityIndicator color="#fff" />}
        </View>
      </Scene>
    );
  }

  const net = card.intent === 'networking';
  // Already matched (e.g. opened from a chat): nothing to like or pass.
  const matched = card.matched;
  const [hero, ...rest] = card.photos;
  const sub = net ? [card.role_title, card.industry].filter(Boolean).join(' · ') : [card.headline, card.home_city].filter(Boolean).join(' · ');
  // Prompts and the other photos take turns, as in the kit.
  const blocks: ReactNode[] = [];
  const n = Math.max(card.prompts.length, rest.length);
  for (let i = 0; i < n; i++) {
    const pr = card.prompts[i];
    if (pr) {
      blocks.push(
        <Glass key={pr.id} r={20} style={{ padding: 16, flexDirection: 'row', alignItems: 'flex-end', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Label>{pr.label}</Label>
            <Text style={{ fontFamily: font.semibold, fontSize: 18, lineHeight: 24, color: '#fff', marginTop: 6 }}>{pr.answer}</Text>
          </View>
          {matched ? null : <IconBtn name="like" label={`Like ${card.first_name}’s answer`} size={38}
            onPress={() => setLiking({ kind: 'prompt', id: pr.id, version: pr.version, label: pr.label, answer: pr.answer })} />}
        </Glass>,
      );
    }
    const ph = rest[i];
    if (ph) {
      blocks.push(
        <View key={ph.id} style={{ borderRadius: 22, overflow: 'hidden', borderWidth: 1, borderColor: C.line2 }}>
          {ph.url ? <Image source={{ uri: ph.url }} style={{ width: '100%', height: (width - 32) * 1.1 }} contentFit="cover" accessibilityLabel={`${card.first_name}’s photo`} />
            : <View style={{ height: 200, backgroundColor: C.glass1 }} />}
          {matched ? null : (
            <View style={{ position: 'absolute', right: 12, bottom: 12 }}>
              <IconBtn name="like" label={`Like ${card.first_name}’s photo`} size={38} onPress={() => setLiking({ kind: 'photo', id: ph.id, version: ph.version, url: ph.url })} />
            </View>
          )}
        </View>,
      );
    }
  }

  return (
    <Scene>
      <ScrollView contentContainerStyle={{ paddingBottom: 120 }} showsVerticalScrollIndicator={false}>
        <View style={{ height: width * 1.05 }}>
          {hero?.url ? <Image source={{ uri: hero.url }} style={{ flex: 1 }} contentFit="cover" contentPosition="top" accessibilityLabel={`${card.first_name}’s main photo`} />
            : <View style={{ flex: 1, backgroundColor: C.glass1 }} />}
          <LinearGradient colors={['rgba(7,8,10,0.5)', 'rgba(7,8,10,0)', 'rgba(7,8,10,0.2)', '#07080a']} locations={[0, 0.25, 0.6, 1]}
            style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} />
          <View style={{ position: 'absolute', top: 56, left: 14 }}>
            <IconBtn name="chev-left" label="Back" size={40} onPress={back} />
          </View>
          <View style={{ position: 'absolute', left: 16, right: 16, bottom: 6, gap: 4 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text accessibilityRole="header" style={{ fontFamily: font.semibold, fontSize: 32, letterSpacing: -0.7, color: '#fff' }}>
                {card.first_name}{card.age ? `, ${card.age}` : ''}
              </Text>
              {card.verified ? <Verified size={22} /> : null}
            </View>
            {sub ? <Small style={{ color: C.text1 }}>{sub}</Small> : null}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 }}>
              <LiveDot />
              <Small><Mono style={{ fontSize: 13 }}>{card.free_label}</Mono> free · Zone {card.zone_code}{card.side === 'airside' ? ', after security' : ''}</Small>
            </View>
          </View>
        </View>

        <View style={{ paddingHorizontal: 16, gap: 12, marginTop: 10 }}>
          <Rise style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Label>Here for</Label>
            <Chip title={net ? 'Networking' : 'Dating'} icon={net ? 'briefcase' : 'like'} on={!net} outline={net} />
          </Rise>
          {net ? (
            <>
              {card.company ? <Facts rows={[['Company', card.company]]} /> : null}
              {card.can_help_with.length ? <Tags title="Can help with" tags={card.can_help_with} /> : null}
              {card.looking_for.length ? <Tags title="Looking for" tags={card.looking_for} on /> : null}
            </>
          ) : null}
          {blocks.map((b, i) => <Rise key={i} d={Math.min(i + 1, 4)}>{b}</Rise>)}
          <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 8 }}>
            <Pressable accessibilityRole="button" onPress={() => setBlocking(true)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 14 }}>
              <Icon name="block" size={15} color={C.text2} />
              <Small style={{ color: C.text2 }}>Block {card.first_name}</Small>
            </Pressable>
            <Pressable accessibilityRole="button"
              onPress={() => openReport(card.profile_id, card.first_name)}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 14 }}>
              <Icon name="flag" size={15} color={C.text2} />
              <Small style={{ color: C.text2 }}>Report {card.first_name}</Small>
            </Pressable>
          </View>
        </View>
      </ScrollView>

      {matched ? null : <Glass strong rim r={999} style={{ position: 'absolute', left: 12, right: 12, bottom: 28, flexDirection: 'row', alignItems: 'center', gap: 8, padding: 6 }}>
        <IconBtn name="close" label={`Pass on ${card.first_name}`} size={46}
          onPress={() => { void pass(card.profile_id).catch(() => undefined); back(); }} />
        <Btn title={net ? `Connect with ${card.first_name}` : `Like ${card.first_name}`} icon={net ? 'send' : 'like'} style={{ flex: 1 }}
          onPress={() => setLiking({ kind: 'profile' })} />
      </Glass>}

      <LikeSheet to={card.profile_id} name={card.first_name} intent={intent ?? card.intent} target={liking} onClose={() => setLiking(null)}
        onSent={(matchId) => {
          setLiking(null);
          if (matchId) router.replace({ pathname: '/match' as never, params: { match: matchId, name: card.first_name, photo: hero?.url ?? '', intent: card.intent, zone: card.zone_code } });
          else back();
        }} />
      <BlockSheet visible={blocking} profileId={card.profile_id} name={card.first_name} photo={hero?.url}
        onClose={() => setBlocking(false)} onBlocked={() => { setBlocking(false); router.replace('/'); }} />
    </Scene>
  );
}

function Tags({ title, tags, on }: { title: string; tags: string[]; on?: boolean }) {
  return (
    <Glass r={20} style={{ padding: 14, gap: 10 }}>
      <Label>{title}</Label>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{tags.map((t, i) => <Chip key={t} title={t} on={on && i === 0} />)}</View>
    </Glass>
  );
}

function Facts({ rows }: { rows: [string, string][] }) {
  return (
    <Glass r={20} style={{ paddingHorizontal: 14 }}>
      {rows.map(([k, v], i) => (
        <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between', minHeight: 44, alignItems: 'center', borderTopWidth: i ? 1 : 0, borderTopColor: C.line1 }}>
          <Small>{k}</Small><Text style={{ fontFamily: font.medium, fontSize: 15, color: '#fff' }}>{v}</Text>
        </View>
      ))}
    </Glass>
  );
}
