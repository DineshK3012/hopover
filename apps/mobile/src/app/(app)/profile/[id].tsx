import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import type { Intent } from '@/lib/api';
import { openReport } from '@/lib/routes';
import { pass, profileCard, type LikeTarget, type ProfileCard } from '@/lib/discovery';
import { BlockSheet } from '@/ui/block-sheet';
import { Btn, C, ErrorText, Glass, Icon, IconBtn, Scene, Small } from '@/ui/kit';
import { LikeSheet } from '@/ui/like-sheet';
import { ProfileView } from '@/ui/profile-view';

// Someone's profile (kit "Profile-detail"): the card, with like, pass, block and report.
export default function ProfileDetail() {
  const { id, intent } = useLocalSearchParams<{ id: string; intent: Intent }>();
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

  // Already matched (e.g. opened from a chat): nothing to like or pass.
  const matched = card.matched;
  const net = card.intent === 'networking';
  const hero = card.photos[0];

  return (
    <Scene>
      <ProfileView card={card} onBack={back} onLike={matched ? undefined : setLiking}>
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
      </ProfileView>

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
