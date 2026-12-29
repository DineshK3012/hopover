import { router } from 'expo-router';
import { useState } from 'react';
import { TextInput, View } from 'react-native';

import { goToNext, stepOf } from '@/lib/flow';
import { profileOf, useMe } from '@/lib/me';
import { saveNetworking, setIntents } from '@/lib/onboarding';
import { Btn, C, Chip, ErrorText, Field, font, Glass, Label, Rise, Screen, Small, StepHeader, Title, Toggle } from '@/ui/kit';
import { PhotoGrid } from '@/ui/photo-grid';

const CAN_HELP = ['Product strategy', 'Hiring', 'Fundraising', 'Design', 'Engineering', 'Sales'];
const LOOKING = ['Founders', 'Investors', 'Designers', 'Mentors', 'Engineers', 'Customers'];

// Step 6 · kit board "Networking-details", plus one networking photo (dating photos never appear here, FR-01.7).
export default function NetworkingStep() {
  const { me, refresh } = useMe();
  const p = profileOf(me, 'networking');
  const dating = profileOf(me, 'dating');
  const [role, setRole] = useState(p?.role_title ?? '');
  const [industry, setIndustry] = useState(p?.industry ?? '');
  const [company, setCompany] = useState(p?.company_name ?? '');
  const [showCompany, setShowCompany] = useState(p?.show_company ?? false);
  const [canHelp, setCanHelp] = useState<string[]>(p?.can_help_with ?? []);
  const [looking, setLooking] = useState<string[]>(p?.looking_for ?? []);
  const [adding, setAdding] = useState<'help' | 'look' | null>(null);
  const [draft, setDraft] = useState('');
  const [photos, setPhotos] = useState(p?.photos ?? 0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ok = role.trim().length > 0 && photos >= 1;

  const flip = (list: string[], set: (v: string[]) => void, v: string) => set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  function addTag() {
    const t = draft.trim().slice(0, 30);
    if (t && adding === 'help' && !canHelp.includes(t)) setCanHelp([...canHelp, t]);
    if (t && adding === 'look' && !looking.includes(t)) setLooking([...looking, t]);
    setDraft(''); setAdding(null);
  }

  async function save() {
    setBusy(true); setError(null);
    try { await saveNetworking({ role, industry, company, showCompany, canHelp, looking }); goToNext(await refresh(), 'networking'); }
    catch (e) { setError((e as Error).message); }
    setBusy(false);
  }
  // "Do this later" keeps only the Dating profile for now; Networking can be added from the profile later.
  async function later() {
    if (!dating) return;
    setBusy(true); setError(null);
    try { await setIntents(['dating'], dating.gender, dating.show_me); goToNext(await refresh(), 'networking'); }
    catch (e) { setError((e as Error).message); }
    setBusy(false);
  }

  const tags = (all: string[], list: string[], set: (v: string[]) => void, kind: 'help' | 'look') => (
    <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
      {[...all, ...list.filter((x) => !all.includes(x))].map((t) => <Chip key={t} title={t} h={38} on={list.includes(t)} onPress={() => flip(list, set, t)} />)}
      {adding === kind ? (
        <TextInput value={draft} onChangeText={setDraft} autoFocus onSubmitEditing={addTag} onBlur={addTag} returnKeyType="done" maxLength={30}
          placeholder="Type and press return" placeholderTextColor={C.text3} accessibilityLabel="New tag"
          style={{ height: 38, minWidth: 170, borderRadius: 999, paddingHorizontal: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.6)', color: '#fff', fontFamily: font.medium, fontSize: 14 }} />
      ) : <Chip title="Add" icon="plus" outline h={38} onPress={() => setAdding(kind)} />}
    </View>
  );

  return (
    <Screen header={<StepHeader step={stepOf('networking')} onBack={router.canGoBack() ? () => router.back() : undefined} />}
      footer={<>
        <Btn title="Continue" onPress={save} busy={busy} disabled={!ok} />
        {dating ? <Btn title="Do this later" kind="ghost" onPress={later} disabled={busy} /> : null}
      </>}>
      <Rise style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 32 }}>
        <Title parts="What you do" />
        <Chip title="Networking profile" icon="briefcase" />
      </Rise>
      <Rise d={2} style={{ flexDirection: 'row', gap: 10, marginTop: 24 }}>
        <View style={{ flex: 1.2 }}><Field label="Role" value={role} onChangeText={setRole} maxLength={60} placeholder="Product lead" autoCapitalize="words" /></View>
        <View style={{ flex: 1 }}><Field label="Industry" value={industry} onChangeText={setIndustry} maxLength={40} placeholder="Fintech" autoCapitalize="words" /></View>
      </Rise>
      <Rise d={3} style={{ marginTop: 20 }}><Label>Can help with</Label>{tags(CAN_HELP, canHelp, setCanHelp, 'help')}</Rise>
      <Rise d={4} style={{ marginTop: 20 }}><Label>Looking for</Label>{tags(LOOKING, looking, setLooking, 'look')}</Rise>
      <Rise d={5} style={{ marginTop: 20 }}>
        <Field label="Company (optional)" value={company} onChangeText={(t) => { setCompany(t); if (!t.trim()) setShowCompany(false); }} maxLength={60} autoCapitalize="words" />
        <Glass r={16} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 12, paddingVertical: 14, paddingHorizontal: 16 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Small style={{ color: '#fff', fontFamily: font.medium, fontSize: 15 }}>Show company name</Small>
            <Label style={{ marginTop: 2, fontFamily: font.regular }}>{showCompany ? `People see “${company.trim()}”.` : `Off: people only see “${industry.trim() || 'your industry'}”.`}</Label>
          </View>
          <Toggle value={showCompany} onChange={setShowCompany} label="Show company name" disabled={!company.trim()} />
        </Glass>
      </Rise>
      <Rise d={5} style={{ marginTop: 24 }}>
        <Label style={{ marginBottom: 10 }}>Networking photo · at least 1</Label>
        <PhotoGrid intent="networking" slots={3} onChange={setPhotos} />
      </Rise>
      {error ? <View style={{ marginTop: 16 }}><ErrorText>{error}</ErrorText></View> : null}
    </Screen>
  );
}
