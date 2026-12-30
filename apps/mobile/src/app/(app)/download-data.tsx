import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { cancelExport, myExport, requestExport, type ExportRequest } from '@/lib/account';
import { hhmm, shortDate } from '@/lib/time';
import { BackHeader, Body, Btn, Chip, ErrorText, Glass, GlassList, Label, ListRow, Note, Rise, Screen, Small, Tile, Title } from '@/ui/kit';

const INCLUDED = ['Profiles and photos', 'Prompts and basics', 'Matches and chats', 'Trips and check-ins', 'Consent history', 'Reports you filed'];
const STEPS: { key: ExportRequest['state']; label: string }[] = [
  { key: 'requested', label: 'Requested' }, { key: 'preparing', label: 'Preparing' }, { key: 'sent', label: 'Link sent' },
];

// Kit board "Download-data" (HOP-111). Building the file and emailing the link is a server job for the hosted setup.
export default function DownloadData() {
  const [req, setReq] = useState<ExportRequest | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { myExport().then(setReq).catch((e: Error) => setError(e.message)); }, []);

  const run = async (job: () => Promise<unknown>) => {
    setBusy(true); setError(null);
    try { await job(); setReq(await myExport()); } catch (e) { setError((e as Error).message); }
    setBusy(false);
  };
  const at = req ? new Date(req.created_at) : null;
  const reached = req ? STEPS.findIndex((s) => s.key === (req.state === 'ready' ? 'preparing' : req.state)) : -1;

  return (
    <Screen header={<BackHeader onBack={() => router.back()} title="Download my data" />}
      footer={req === undefined ? null : req
        ? <Btn title="Cancel request" kind="glass" busy={busy} onPress={() => void run(cancelExport)} />
        : <Btn title="Request my data" icon="download" busy={busy} onPress={() => void run(requestExport)} />}>
      <Rise style={{ marginTop: 16, gap: 8 }}>
        <Title parts={['Your ', 'data']} />
        <Body>Get a copy of everything Hopover holds about you. It’s your right under India’s DPDP Act.</Body>
      </Rise>
      <Rise d={1} style={{ marginTop: 20, gap: 10 }}>
        <Label>What’s included</Label>
        <GlassList>{INCLUDED.map((t) => <ListRow key={t} lead={<Tile icon="check" size={32} />} title={t} />)}</GlassList>
        <Small>One .zip with JSON files and your photos as JPG.</Small>
      </Rise>
      {req && at ? (
        <Rise d={2} style={{ marginTop: 20 }}>
          <Glass r={20} style={{ padding: 16, gap: 12 }}>
            <Label>Request received {shortDate(at)} · {hhmm(at)}</Label>
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              {STEPS.map((s, i) => <Chip key={s.key} title={s.label} on={i <= reached} outline={i > reached} />)}
            </View>
            <Small>We’ll email a download link within 48 hours. It works for 7 days.</Small>
          </Glass>
        </Rise>
      ) : null}
      {error ? <View style={{ marginTop: 12 }}><ErrorText>{error}</ErrorText></View> : null}
      <Rise d={3}><Note icon="info" style={{ marginTop: 16 }}>Sending the file needs our live servers, which aren’t switched on yet. Your request is saved and will go out once they are.</Note></Rise>
    </Screen>
  );
}
