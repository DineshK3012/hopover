import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { myConsents, setConsent, type Consent, type Purpose } from '@/lib/account';
import { useMe } from '@/lib/me';
import { openDownloadData, openEditProfile } from '@/lib/routes';
import { ActionRow, BackHeader, C, ErrorText, font, Glass, GlassList, Icon, Label, Note, Rise, Screen, Small, Title, Toggle } from '@/ui/kit';

const SEEN = ['First name', 'Age', 'Photos', 'Zone', 'Time range'];
const PRIVATE = ['Gate and seat', 'Flight number', 'Exact time', 'Last name', 'Phone number'];
const WHY: Record<Purpose, { title: string; sub: string }> = {
  location_checkin: { title: 'Location for check-in', sub: 'Proves you are airside. Never shared.' },
  selfie_verification: { title: 'Selfie verification', sub: 'Earns your verified badge.' },
  personalisation: { title: 'Personalised suggestions', sub: 'Orders people by shared interests.' },
  analytics: { title: 'Product analytics', sub: 'Anonymous usage, to fix bugs.' },
  marketing: { title: 'Marketing', sub: 'Occasional news by email. No partners.' },
};

// Kit board "Privacy-centre" (HOP-110): what others see, what stays private, and each consent.
export default function Privacy() {
  const { me } = useMe();
  const first = me && me.has_account ? me.profiles[0]?.intent : undefined;
  const [consents, setConsents] = useState<Consent[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { myConsents().then(setConsents).catch((e: Error) => setError(e.message)); }, []);

  async function flip(c: Consent, v: boolean) {
    setError(null);
    setConsents((cur) => cur && cur.map((x) => (x.purpose === c.purpose ? { ...x, granted: v } : x)));   // at once; undone if it fails
    try { await setConsent(c.purpose, v); }
    catch (e) { setConsents((cur) => cur && cur.map((x) => (x.purpose === c.purpose ? c : x))); setError((e as Error).message); }
  }

  return (
    <Screen header={<BackHeader onBack={() => router.back()} title="Privacy centre" />}>
      <Rise style={{ marginTop: 16 }}><Title parts={['Your ', 'privacy']} /></Rise>
      <Rise d={1} style={{ marginTop: 18, flexDirection: 'row', gap: 10 }}>
        <Column title="Others see" icon="eye" items={SEEN} />
        <Column title="Stays private" icon="lock" items={PRIVATE} />
      </Rise>
      <Rise d={2} style={{ marginTop: 12 }}>
        <GlassList>
          <ActionRow title="Preview my profile" sub="Exactly what others see" onPress={() => first && openEditProfile(first, 'preview')} />
        </GlassList>
      </Rise>
      <Rise d={3} style={{ marginTop: 22, gap: 10 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Label>Your consents</Label><Small>Change any time</Small></View>
        {consents ? (
          <GlassList>
            {consents.map((c) => (
              <ActionRow key={c.purpose} title={WHY[c.purpose].title}
                sub={c.required ? `Required · ${WHY[c.purpose].sub}` : WHY[c.purpose].sub}
                right={<Toggle value={c.granted} disabled={c.required} label={WHY[c.purpose].title} onChange={(v) => void flip(c, v)} />} />
            ))}
          </GlassList>
        ) : null}
        {error ? <ErrorText>{error}</ErrorText> : null}
        <Note icon="info">Each consent is for one purpose only, as India’s DPDP Act asks. Turning one off stops that use from now on.</Note>
      </Rise>
      <Rise d={4} style={{ marginTop: 22 }}>
        <GlassList>
          <ActionRow title="Download my data" sub="A copy of everything we hold" onPress={openDownloadData} />
        </GlassList>
      </Rise>
    </Screen>
  );
}

function Column({ title, icon, items }: { title: string; icon: 'eye' | 'lock'; items: string[] }) {
  return (
    <Glass r={20} style={{ flex: 1, padding: 14, gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Icon name={icon} size={16} color={C.text2} /><Label>{title}</Label></View>
      {items.map((t) => <Text key={t} style={{ fontFamily: font.medium, fontSize: 15, color: icon === 'lock' ? C.text2 : '#fff' }}>{t}</Text>)}
    </Glass>
  );
}
