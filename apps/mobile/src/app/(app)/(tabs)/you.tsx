import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { useMe, type MyProfile } from '@/lib/me';
import { signPhotos } from '@/lib/photos';
import { openCheckIn, openEditProfile, openHelp, openMyReports, openPrivacy, openSafety, openSettings, openTrip } from '@/lib/routes';
import { useSettings } from '@/lib/settings';
import { useTabs } from '@/lib/tabs';
import { ActionRow, Avatar, Btn, Chip, font, Glass, GlassList, Label, Rise, Screen, Small, Tile, Verified } from '@/ui/kit';
import { InboxBell } from '@/ui/inbox-bell';
import { useTabSpace } from '@/ui/tab-bar';
import { hmm } from '@/ui/trip-bits';

const NONE: MyProfile[] = [];

// Kit board "You": who you are, your profiles, this trip, and the doors to privacy, safety, settings and help.
export default function You() {
  const { me } = useMe();
  const { settings } = useSettings();
  const tabSpace = useTabSpace();
  const { trip, leftMs } = useTabs();
  const [photo, setPhoto] = useState<string | undefined>();
  const profiles = me && me.has_account ? me.profiles : NONE;
  const key = profiles.find((p) => p.main_photo)?.main_photo ?? null;
  // Signed links are cached, so this only asks storage when the main photo changes.
  useEffect(() => {
    if (!key) return;
    let live = true;
    signPhotos([key]).then((m) => { if (live) setPhoto(m.get(key)); }).catch(() => undefined);
    return () => { live = false; };
  }, [key]);

  if (!me || !me.has_account) return null;
  const pct = profiles.length ? Math.round(profiles.reduce((a, p) => a + p.completeness, 0) / profiles.length) : null;
  const live = trip?.live_intents ?? [];
  const sub = live.length === 2 ? 'Both live on this trip' : live.length === 1 ? `${live[0] === 'dating' ? 'Dating' : 'Networking'} live on this trip` : 'Live when you check in';
  const headline = profiles.find((p) => p.intent === 'networking')?.role_title;

  return (
    <Screen bottomSpace={tabSpace} header={<><View style={{ flex: 1 }} /><InboxBell /></>}>
      <Rise style={{ marginTop: 4, flexDirection: 'row', alignItems: 'center', gap: 16 }}>
        <Avatar uri={photo} size={76} label={me.first_name} />
        <View style={{ flex: 1, gap: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text accessibilityRole="header" style={{ fontFamily: font.semibold, fontSize: 26, letterSpacing: -0.5, color: '#fff' }}>{me.first_name}, {me.age}</Text>
            {settings?.selfie_verified ? <Verified size={20} /> : null}
          </View>
          {headline ? <Small>{headline}</Small> : null}
          {pct !== null ? <View style={{ flexDirection: 'row' }}><Chip title={`Profile ${pct}%`} mono h={26} /></View> : null}
        </View>
      </Rise>

      <Rise d={1} style={{ marginTop: 24, gap: 10 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <Label>Your profiles</Label><Small>{sub}</Small>
        </View>
        {profiles.map((p) => {
          const net = p.intent === 'networking';
          return (
            <Glass key={p.intent} r={20} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 }}>
              <Tile icon={net ? 'briefcase' : 'like'} size={40} on={live.includes(p.intent)} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: font.semibold, fontSize: 16, color: '#fff' }}>{net ? 'Networking' : 'Dating'}</Text>
                <Small>{net ? [p.role_title, p.industry].filter(Boolean).join(' · ') : `${p.photos} photo${p.photos === 1 ? '' : 's'} · ${p.prompts} prompt${p.prompts === 1 ? '' : 's'}`}</Small>
              </View>
              <Btn title="Edit" kind="glass" sm label={`Edit your ${net ? 'Networking' : 'Dating'} profile`} onPress={() => openEditProfile(p.intent)} />
            </Glass>
          );
        })}
      </Rise>

      <Rise d={2} style={{ marginTop: 20, gap: 10 }}>
        <Label>Current trip</Label>
        {trip ? <Btn title={`${trip.airport_iata} ${trip.terminal_code} · ${hmm(leftMs)} left`} icon="ticket" kind="glass" onPress={openTrip} />
          : <Btn title="Check in at the airport" icon="plane" kind="glass" onPress={openCheckIn} />}
      </Rise>

      <Rise d={3} style={{ marginTop: 20 }}>
        <GlassList>
          <ActionRow icon="lock" title="Privacy centre" sub="What others see, and your consents" onPress={openPrivacy} />
          <ActionRow icon="shield-check" title="Safety centre" sub="Tips, Hide me, emergency" onPress={openSafety} />
          <ActionRow icon="flag" title="Your reports" sub="What happened to reports you made" onPress={openMyReports} />
          <ActionRow icon="settings" title="Settings" sub="Discovery, notifications, account" onPress={openSettings} />
          <ActionRow icon="help" title="Help" sub="Questions and support" onPress={openHelp} />
        </GlassList>
      </Rise>
    </Screen>
  );
}
