import { useState } from 'react';
import { Switch, View } from 'react-native';

import { goToNext, stepNumber } from '@/lib/flow';
import { profileOf, useMe } from '@/lib/me';
import { saveNetworking } from '@/lib/onboarding';
import { Body, Button, C, Chip, ErrorText, Field, H1, Label, Screen, StepBar } from '@/ui/hop';
import { PhotoGrid } from '@/ui/photo-grid';

const CAN_HELP = ['Product strategy', 'Hiring', 'Fundraising', 'Design', 'Engineering', 'Sales', 'Marketing'];
const LOOKING = ['Founders', 'Investors', 'Designers', 'Mentors', 'Engineers', 'Customers'];

// Step 6 · Networking details plus one photo. Dating photos never appear here (FR-01.7).
export default function NetworkingStep() {
  const { me, refresh } = useMe();
  const p = profileOf(me, 'networking');
  const [role, setRole] = useState(p?.role_title ?? '');
  const [industry, setIndustry] = useState(p?.industry ?? '');
  const [company, setCompany] = useState(p?.company_name ?? '');
  const [showCompany, setShowCompany] = useState(p?.show_company ?? false);
  const [canHelp, setCanHelp] = useState<string[]>(p?.can_help_with ?? []);
  const [looking, setLooking] = useState<string[]>(p?.looking_for ?? []);
  const [photos, setPhotos] = useState(p?.photos ?? 0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ok = role.trim().length > 0 && photos >= 1;

  const flip = (list: string[], set: (v: string[]) => void, v: string) => set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await saveNetworking({ role, industry, company, showCompany, canHelp, looking });
      goToNext(await refresh());
    } catch (e) { setError((e as Error).message); }
    setBusy(false);
  }

  return (
    <Screen scroll top={<StepBar {...stepNumber('networking')} />} footer={<Button title="Continue" onPress={save} busy={busy} disabled={!ok} />}>
      <H1>What you do</H1>
      <Body>Your networking profile. It’s separate from Dating.</Body>
      <Label>Profile photo</Label>
      <PhotoGrid intent="networking" slots={3} onChange={setPhotos} />
      <Field label="Role" value={role} onChangeText={setRole} maxLength={60} placeholder="Product designer" autoCapitalize="words" />
      <Field label="Industry" value={industry} onChangeText={setIndustry} maxLength={40} placeholder="Fintech" autoCapitalize="words" />
      <Field label="Company (optional)" value={company} onChangeText={setCompany} maxLength={60} autoCapitalize="words" />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Body style={{ color: C.text }}>Show company name</Body>
          <Body style={{ fontSize: 13 }}>{showCompany ? 'People see your company.' : `Off: people only see “${industry.trim() || 'your industry'}”.`}</Body>
        </View>
        <Switch value={showCompany} onValueChange={setShowCompany} disabled={!company.trim()} accessibilityLabel="Show company name" />
      </View>
      <Label>Can help with</Label>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {CAN_HELP.map((t) => <Chip key={t} title={t} on={canHelp.includes(t)} onPress={() => flip(canHelp, setCanHelp, t)} />)}
      </View>
      <Label>Looking for</Label>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {LOOKING.map((t) => <Chip key={t} title={t} on={looking.includes(t)} onPress={() => flip(looking, setLooking, t)} />)}
      </View>
      {error ? <ErrorText>{error}</ErrorText> : null}
    </Screen>
  );
}
