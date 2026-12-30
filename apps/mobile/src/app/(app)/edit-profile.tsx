import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { Intent } from '@/lib/api';
import type { ProfileCard } from '@/lib/discovery';
import { profileOf, sameGenders, SHOW_ME, useMe, type Gender } from '@/lib/me';
import { openEditNetworking, openEditPrompts } from '@/lib/routes';
import { myCard, myProfile, saveBasics, type EditableProfile } from '@/lib/profile';
import {
  BackHeader, Btn, C, Chip, ErrorText, Field, font, Glass, IconBtn, Label, Loading, Mono, Note, Rise, Scene, Screen, Seg, Small,
} from '@/ui/kit';
import { PhotoGrid } from '@/ui/photo-grid';
import { ProfileView } from '@/ui/profile-view';


// Kit boards "Edit-profile" and "Profile-preview" (HOP-030). Each section saves on its own.
export default function EditProfile() {
  const params = useLocalSearchParams<{ intent: Intent; tab?: 'edit' | 'preview' }>();
  const { me, refresh } = useMe();
  const mine = me && me.has_account ? me.profiles.map((p) => p.intent) : [];
  const [intent, setIntent] = useState<Intent>(params.intent ?? mine[0] ?? 'dating');
  const [tab, setTab] = useState<'edit' | 'preview'>(params.tab ?? 'edit');
  const [p, setP] = useState<EditableProfile | null>(null);
  const [card, setCard] = useState<ProfileCard | null>(null);
  const photoCount = profileOf(me, intent)?.photos ?? 0;
  const [error, setError] = useState<string | null>(null);

  // Prompts and networking details are edited on their own screens, so read again on the way back.
  // The preview card is only fetched when the Preview tab is open.
  const load = useCallback(() => {
    setError(null);
    if (tab === 'preview') myCard(intent).then(setCard).catch((e: Error) => setError(e.message));
    else myProfile(intent).then(setP).catch((e: Error) => setError(e.message));
  }, [intent, tab]);
  useFocusEffect(load);

  // Which profile is a title-level choice (the header), so the one segmented control is Edit / Preview.
  const other: Intent = intent === 'dating' ? 'networking' : 'dating';
  const label = (i: Intent) => (i === 'dating' ? 'Dating' : 'Networking');
  const switcher = mine.includes(other) ? (
    <Chip title={label(other)} icon={other === 'dating' ? 'like' : 'briefcase'} h={34}
      onPress={() => { setP(null); setCard(null); setIntent(other); }} />
  ) : null;
  const tabs = <Seg label="Edit or preview" value={tab} onChange={setTab}
    options={[{ value: 'edit', label: 'Edit' }, { value: 'preview', label: 'Preview' }]} />;

  if (tab === 'preview') {
    return (
      <Scene>
        {card ? (
          <ProfileView card={card}>
            {photoCount > card.photos.length ? <Note icon="image">Photos waiting for review show to others once they’re approved.</Note> : null}
            {!card.zone_code ? <Note icon="pin">Your zone and free time show here when you’re checked in.</Note> : null}
            <Note icon="lock">Gate, seat and flight are never shown.</Note>
          </ProfileView>
        ) : error ? <View style={{ flex: 1, justifyContent: 'center', padding: 24 }}><ErrorText>{error}</ErrorText></View> : <Loading />}
        {/* A solid bar, so the controls stay readable over any photo. */}
        <SafeAreaView edges={['top']} style={{ position: 'absolute', left: 0, right: 0, top: 0, paddingHorizontal: 12 }}>
          <Glass strong r={999} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 6, marginTop: 6 }}>
            <IconBtn name="chev-left" label="Back" size={40} onPress={() => router.back()} />
            <View style={{ flex: 1 }}>{tabs}</View>
          </Glass>
        </SafeAreaView>
      </Scene>
    );
  }

  const net = intent === 'networking';
  return (
    <Screen header={<BackHeader onBack={() => router.back()} title={`${label(intent)} profile`} right={switcher ?? undefined} />}>
      <Rise style={{ marginTop: 12 }}>{tabs}</Rise>
      {error ? <View style={{ marginTop: 16 }}><ErrorText>{error}</ErrorText></View> : null}
      {!p ? <View style={{ marginTop: 40 }}><Loading /></View> : (
        <>
          <Rise d={1} style={{ marginTop: 24 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 }}>
              <Label>Photos</Label><Mono style={{ fontSize: 13 }}>{photoCount}/{net ? 3 : 6}</Mono>
            </View>
            <PhotoGrid key={intent} intent={intent} slots={net ? 3 : 6} onChange={() => void refresh()} />
          </Rise>

          <Rise d={2} style={{ marginTop: 24, gap: 10 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Label>Prompts</Label>
              <Btn title="Edit" kind="ghost" sm label="Edit prompts" style={{ marginRight: -12 }}
                onPress={() => openEditPrompts(intent)} />
            </View>
            {p.prompts.length ? p.prompts.map((q) => (
              <Glass key={q.prompt_id} r={18} style={{ padding: 14 }}>
                <Label>{q.text}</Label>
                <Text style={{ fontFamily: font.semibold, fontSize: 16, lineHeight: 22, color: '#fff', marginTop: 4 }}>{q.answer}</Text>
              </Glass>
            )) : <Small>No prompts yet. They give people something to reply to.</Small>}
          </Rise>

          {net ? (
            <Rise d={3} style={{ marginTop: 24, gap: 10 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Label>Networking details</Label>
                <Btn title="Edit" kind="ghost" sm label="Edit networking details" style={{ marginRight: -12 }}
                  onPress={openEditNetworking} />
              </View>
              <NetworkingSummary />
            </Rise>
          ) : null}

          <Basics key={intent} p={p} onSaved={async () => { await refresh(); load(); }} />
        </>
      )}
    </Screen>
  );
}

function NetworkingSummary() {
  const { me } = useMe();
  const n = me && me.has_account ? me.profiles.find((x) => x.intent === 'networking') : undefined;
  if (!n) return null;
  return (
    <Glass r={18} style={{ padding: 14, gap: 4 }}>
      <Text style={{ fontFamily: font.semibold, fontSize: 16, color: '#fff' }}>{[n.role_title, n.industry].filter(Boolean).join(' · ')}</Text>
      {n.company_name ? <Small>{n.company_name}{n.show_company ? '' : ' (hidden)'}</Small> : null}
      {n.can_help_with.length ? <Small>Can help with {n.can_help_with.join(', ')}</Small> : null}
      {n.looking_for.length ? <Small>Looking for {n.looking_for.join(', ')}</Small> : null}
    </Glass>
  );
}

function Basics({ p, onSaved }: { p: EditableProfile; onSaved: () => Promise<void> }) {
  const net = p.intent === 'networking';
  const [headline, setHeadline] = useState(p.headline ?? '');
  const [city, setCity] = useState(p.home_city ?? '');
  const [langs, setLangs] = useState(p.languages.join(', '));
  const [showMe, setShowMe] = useState<Gender[]>(p.show_me ?? ['man']);
  const [ageMin, setAgeMin] = useState(String(p.age_min ?? 18));
  const [ageMax, setAgeMax] = useState(String(p.age_max ?? 99));
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const edit = <T,>(set: (v: T) => void) => (v: T) => { set(v); setSaved(false); };

  async function save() {
    setBusy(true); setError(null);
    try {
      await saveBasics(p.intent, {
        headline, homeCity: city, languages: langs.split(',').map((l) => l.trim()).filter(Boolean),
        ...(net ? {} : { showMe, ageMin: Number(ageMin), ageMax: Number(ageMax) }),
      });
      await onSaved();
      setSaved(true);
    } catch (e) { setError((e as Error).message); }
    setBusy(false);
  }

  return (
    <Rise d={4} style={{ marginTop: 24, gap: 14 }}>
      <Label>Basics</Label>
      {net ? null : <Field label="Work" value={headline} onChangeText={edit(setHeadline)} maxLength={80} placeholder="Product lead" />}
      <Field label="Home city" value={city} onChangeText={edit(setCity)} maxLength={40} placeholder="Pune" autoCapitalize="words" />
      <Field label="Languages" value={langs} onChangeText={edit(setLangs)} placeholder="English, Hindi" autoCapitalize="words"
        hint={<Small style={{ color: C.text3 }}>Separate them with commas, up to 6.</Small>} />
      {net ? null : (
        <>
          <View style={{ gap: 8 }}>
            <Label>Who you’d like to meet</Label>
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              {SHOW_ME.map((o) => <Chip key={o.label} title={o.label} h={38} on={sameGenders(showMe, o.v)} onPress={() => edit(setShowMe)(o.v)} />)}
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-end' }}>
            <View style={{ flex: 1 }}><Field label="Ages from" value={ageMin} onChangeText={edit(setAgeMin)} keyboardType="number-pad" maxLength={2} mono /></View>
            <View style={{ flex: 1 }}><Field label="to" value={ageMax} onChangeText={edit(setAgeMax)} keyboardType="number-pad" maxLength={2} mono /></View>
          </View>
        </>
      )}
      {error ? <ErrorText>{error}</ErrorText> : null}
      <Btn title={saved ? 'Saved' : 'Save basics'} icon={saved ? 'check' : undefined} kind="glass" busy={busy} disabled={saved} onPress={save} />
    </Rise>
  );
}
