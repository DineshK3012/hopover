import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { goToNext, stepNumber } from '@/lib/flow';
import { useMe } from '@/lib/me';
import { promptCatalogue, savePrompts, type CataloguePrompt } from '@/lib/onboarding';
import { Body, Button, C, Card, Chip, ErrorText, H1, Label, Screen, StepBar } from '@/ui/hop';

type Answer = { prompt: CataloguePrompt; text: string };

// Step 5 · Prompts for the dating profile: answer 2 or 3, up to 150 characters each.
export default function PromptsStep() {
  const { refresh } = useMe();
  const [catalogue, setCatalogue] = useState<CataloguePrompt[]>([]);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [picking, setPicking] = useState(true);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { promptCatalogue('dating').then(setCatalogue).catch((e: Error) => setError(e.message)); }, []);

  const filled = answers.filter((a) => a.text.trim().length > 0);
  const ok = filled.length >= 2 && filled.length === answers.length;

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await savePrompts('dating', answers.map((a) => ({ prompt_id: a.prompt.id, answer: a.text.trim() })));
      goToNext(await refresh());
    } catch (e) { setError((e as Error).message); }
    setBusy(false);
  }

  const chosen = new Set(answers.map((a) => a.prompt.id));
  return (
    <Screen scroll scrollRef={scrollRef} top={<StepBar {...stepNumber('prompts')} />} footer={<Button title="Continue" onPress={save} busy={busy} disabled={!ok} />}>
      <H1>Give people an easy opener</H1>
      <Body>Answer 2 or 3 prompts. People can like a prompt to start a chat.</Body>
      {answers.map((a, i) => (
        <Card key={a.prompt.id}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Label>{a.prompt.text}</Label>
            <Pressable accessibilityRole="button" accessibilityLabel={`Remove prompt ${a.prompt.text}`} hitSlop={10}
              onPress={() => setAnswers((cur) => cur.filter((_, j) => j !== i))}>
              <Text style={{ color: C.text3, fontSize: 13 }}>Remove</Text>
            </Pressable>
          </View>
          <TextInput value={a.text} maxLength={150} multiline autoFocus={i === answers.length - 1 && a.text === ''}
            onFocus={() => setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 250)} placeholder="Your answer" placeholderTextColor={C.text3}
            accessibilityLabel={a.prompt.text} onChangeText={(t) => setAnswers((cur) => cur.map((x, j) => (j === i ? { ...x, text: t } : x)))}
            style={{ color: C.text, fontSize: 17, minHeight: 48, paddingVertical: 6 }} />
          <Text style={{ color: C.text3, fontSize: 12, alignSelf: 'flex-end' }}>{a.text.length}/150</Text>
        </Card>
      ))}
      {answers.length < 3 ? (
        picking || answers.length === 0 ? (
          <>
            <Label>Choose a prompt</Label>
            <View style={{ gap: 8 }}>
              {catalogue.filter((c) => !chosen.has(c.id)).map((c) => (
                <Chip key={c.id} title={c.text} sub={c.category === 'travel' ? 'Travel' : 'Dating'} on={false}
                  onPress={() => { setAnswers((cur) => [...cur, { prompt: c, text: '' }]); setPicking(false); }} />
              ))}
            </View>
          </>
        ) : <Button title="Add another prompt" kind="glass" onPress={() => setPicking(true)} />
      ) : null}
      {error ? <ErrorText>{error}</ErrorText> : null}
    </Screen>
  );
}
