import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import type { Intent } from '@/lib/api';
import { promptCatalogue, savePrompts, type CataloguePrompt } from '@/lib/onboarding';
import {
  BackHeader, Body, Btn, C, Chip, ErrorText, Field, font, Glass, Icon, IconBtn, Label, Mono, Rise, Screen, Seg, Title, type IconName,
} from './kit';

export type Answer = { prompt: CataloguePrompt; text: string };

/**
 * Kit boards "Prompts" and "Prompt-picker" (the picker opens over the editor, so nothing is lost).
 * Used by sign-up step 5 and by Edit profile. Dating needs 2 or 3 answers; Networking 0 to 3.
 */
export function PromptEditor({ intent, header, initial = [], saveTitle, onSaved }: {
  intent: Intent; header: ReactNode; initial?: Answer[]; saveTitle: string; onSaved: () => Promise<void>;
}) {
  const min = intent === 'dating' ? 2 : 0;
  const [catalogue, setCatalogue] = useState<CataloguePrompt[]>([]);
  const [answers, setAnswers] = useState<Answer[]>(initial);
  const [editing, setEditing] = useState<number | null>(null);
  const [picking, setPicking] = useState<{ replace: number | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { promptCatalogue(intent).then(setCatalogue).catch((e: Error) => setError(e.message)); }, [intent]);

  const filled = answers.filter((a) => a.text.trim().length > 0);
  const ok = filled.length >= min && filled.length === answers.length;

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await savePrompts(intent, answers.map((a) => ({ prompt_id: a.prompt.id, answer: a.text.trim() })));
      await onSaved();
    } catch (e) { setError((e as Error).message); }
    setBusy(false);
  }

  function choose(p: CataloguePrompt) {
    if (picking?.replace != null) {
      const i = picking.replace;
      setAnswers((cur) => cur.map((a, j) => (j === i ? { ...a, prompt: p } : a)));
      setEditing(i);
    } else {
      setAnswers((cur) => [...cur, { prompt: p, text: '' }]);
      setEditing(answers.length);
    }
    setPicking(null);
  }

  // Kit "Popular right now": the first two catalogue prompts not answered yet (catalogue order is the curated order).
  const popular = catalogue.filter((c) => !answers.some((a) => a.prompt.id === c.id)).slice(0, 2);

  if (picking) {
    return <PromptPicker catalogue={catalogue} taken={new Set(answers.map((a) => a.prompt.id))} onBack={() => setPicking(null)} onChoose={choose} />;
  }

  return (
    <Screen header={header} footer={<Btn title={saveTitle} onPress={save} busy={busy} disabled={!ok} />}>
      <Rise style={{ marginTop: 32 }}><Title parts="Give them an opener" /></Rise>
      <Rise d={1} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, marginTop: 10 }}>
        <Body style={{ flex: 1 }}>{min ? 'Answer 2 or 3 prompts.' : 'Up to 3 prompts, if you like.'} Easy to reply to beats clever.</Body>
        <Mono style={{ fontSize: 14 }}>{filled.length} of 3</Mono>
      </Rise>
      <View style={{ marginTop: 24, gap: 12 }}>
        {answers.map((a, i) => editing === i ? (
          <Rise key={a.prompt.id} d={0}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: -2 }}>
              <Label>{a.prompt.text}</Label>
              <Btn title="Swap" kind="ghost" sm onPress={() => setPicking({ replace: i })} style={{ marginRight: -12 }} />
            </View>
            <Field value={a.text} autoFocus multiline maxLength={150} placeholder="Your answer" accessibilityLabel={a.prompt.text}
              onChangeText={(t) => setAnswers((cur) => cur.map((x, j) => (j === i ? { ...x, text: t } : x)))}
              onBlur={() => setEditing(null)}
              style={{ minHeight: 96, fontSize: 16, lineHeight: 23, textAlignVertical: 'top', borderColor: 'rgba(255,255,255,0.7)', backgroundColor: C.glass2 }}
              hint={<View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Label style={{ fontFamily: font.regular }}>Keep it short and real.</Label>
                <Mono style={{ fontSize: 13, color: C.text3 }}>{a.text.length}/150</Mono>
              </View>} />
          </Rise>
        ) : (
          <Rise key={a.prompt.id} d={0}>
            <Pressable accessibilityRole="button" accessibilityLabel={`Edit answer: ${a.prompt.text}`} onPress={() => setEditing(i)}>
              <Glass rim r={22} style={{ paddingVertical: 16, paddingLeft: 18, paddingRight: 8, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Label>{a.prompt.text}</Label>
                  <Text style={{ fontFamily: font.semibold, fontSize: 18, lineHeight: 23, color: a.text ? '#fff' : C.text3, marginTop: 6 }}>{a.text || 'Tap to answer'}</Text>
                </View>
                <IconBtn name="edit" label={`Edit answer: ${a.prompt.text}`} plain onPress={() => setEditing(i)} />
                <IconBtn name="trash" label={`Remove prompt: ${a.prompt.text}`} plain
                  onPress={() => { setAnswers((cur) => cur.filter((_, j) => j !== i)); setEditing(null); }} />
              </Glass>
            </Pressable>
          </Rise>
        ))}
      </View>
      {answers.length < 3 ? (
        <Rise d={4}><Btn title={answers.length ? 'Add another prompt' : 'Choose a prompt'} kind="dashed" icon="plus" style={{ marginTop: 16 }}
          onPress={() => setPicking({ replace: null })} /></Rise>
      ) : null}
      {answers.length < 3 && popular.length ? (
        <Rise d={5} style={{ marginTop: 24, gap: 10 }}>
          <Label>Popular right now</Label>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {popular.map((p) => <Chip key={p.id} title={p.text} h={38} onPress={() => choose(p)} />)}
          </View>
        </Rise>
      ) : null}
      {error ? <View style={{ marginTop: 16 }}><ErrorText>{error}</ErrorText></View> : null}
    </Screen>
  );
}

const GROUPS: { key: CataloguePrompt['category']; label: string; icon: IconName }[] = [
  { key: 'dating', label: 'Dating', icon: 'like' },
  { key: 'networking', label: 'Networking', icon: 'briefcase' },
  { key: 'travel', label: 'Travel', icon: 'plane' },
];

function PromptPicker({ catalogue, taken, onBack, onChoose }: {
  catalogue: CataloguePrompt[]; taken: Set<number>; onBack: () => void; onChoose: (p: CataloguePrompt) => void;
}) {
  const [q, setQ] = useState('');
  const [tab, setTab] = useState<'all' | CataloguePrompt['category']>('all');
  const [sel, setSel] = useState<number | null>(null);
  const present = GROUPS.filter((g) => catalogue.some((c) => c.category === g.key));
  const list = useMemo(() => catalogue.filter((c) => !taken.has(c.id) && (tab === 'all' || c.category === tab)
    && c.text.toLowerCase().includes(q.trim().toLowerCase())), [catalogue, taken, tab, q]);
  const chosen = catalogue.find((c) => c.id === sel);

  return (
    <Screen header={<BackHeader onBack={onBack} title="Choose a prompt" />}
      footer={<Btn title="Use this prompt" disabled={!chosen} onPress={() => chosen && onChoose(chosen)} />}>
      <Rise style={{ marginTop: 20 }}>
        <View>
          <View style={{ position: 'absolute', left: 16, top: 0, bottom: 0, justifyContent: 'center', zIndex: 1 }}><Icon name="search" size={18} color={C.text3} /></View>
          <TextInput value={q} onChangeText={setQ} placeholder="Search prompts" placeholderTextColor={C.text3} accessibilityLabel="Search prompts"
            style={{ minHeight: 48, borderRadius: 999, paddingLeft: 46, paddingRight: 16, fontSize: 16, fontFamily: font.regular, color: '#fff', backgroundColor: C.glass1, borderWidth: 1, borderColor: C.line2 }} />
        </View>
      </Rise>
      <Rise d={1} style={{ marginTop: 12 }}>
        <Seg label="Prompt type" value={tab} onChange={setTab}
          options={[{ value: 'all', label: 'All' }, ...present.map((g) => ({ value: g.key, label: g.label }))]} />
      </Rise>
      <Rise d={2} style={{ marginTop: 4 }}>
        {present.map((g) => {
          const items = list.filter((c) => c.category === g.key);
          if (!items.length) return null;
          return (
            <View key={g.key}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 20, marginBottom: 8 }}>
                <Icon name={g.icon} size={16} color={C.text3} /><Label>{g.label}</Label>
              </View>
              {items.map((c) => {
                const on = sel === c.id;
                return (
                  <Pressable key={c.id} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => setSel(c.id)}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingHorizontal: 16, borderRadius: 16, borderWidth: 1,
                      borderColor: on ? 'rgba(255,255,255,0.8)' : 'transparent', backgroundColor: on ? C.glass2 : 'transparent' }}>
                    <Text style={{ flex: 1, fontFamily: on ? font.medium : font.regular, fontSize: 16, color: '#fff' }}>{c.text}</Text>
                    {on ? <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}><Icon name="check" size={15} color="#000" strokeWidth={2.2} /></View> : null}
                  </Pressable>
                );
              })}
            </View>
          );
        })}
        {!list.length ? <Body style={{ marginTop: 24 }}>No prompts match “{q}”.</Body> : null}
      </Rise>
    </Screen>
  );
}
