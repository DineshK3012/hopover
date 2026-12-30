import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { myReports, reasonLabel, type MyReport } from '@/lib/safety';
import { shortDate } from '@/lib/time';
import { BackHeader, Chip, CircleIcon, EmptyState, ErrorText, GlassList, ListRow, Loading, Rise, Screen, Small, Title } from '@/ui/kit';

const STATUS: Record<MyReport['status'], { label: string; live?: boolean; outline?: boolean }> = {
  received: { label: 'Received', outline: true },
  in_review: { label: 'In review', live: true },
  action_taken: { label: 'Action taken' },
  closed: { label: 'Closed', outline: true },
};

// Your reports and how far each has got (FR-08.3). Never shows who they were about.
export default function MyReports() {
  const [rows, setRows] = useState<MyReport[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useFocusEffect(useCallback(() => {
    myReports().then(setRows).catch((e: Error) => { setError(e.message); setRows([]); });
  }, []));

  return (
    <Screen header={<BackHeader onBack={() => router.back()} />}>
      <Rise><Title parts="Your reports" /></Rise>
      <Rise d={1}><Small style={{ marginTop: 6 }}>We let you know what happened, without naming anyone.</Small></Rise>
      {error ? <View style={{ marginTop: 12 }}><ErrorText>{error}</ErrorText></View> : null}
      {rows === null ? <Loading /> : rows.length === 0 ? (
        <EmptyState title="No reports" accent="yet" body="If anyone makes you uncomfortable, report them from the chat or their profile."
          art={<CircleIcon name="flag" />} />
      ) : (
        <Rise d={2} style={{ marginTop: 18 }}>
          <GlassList>
            {rows.map((r) => {
              const st = STATUS[r.status];
              return <ListRow key={r.report_id} title={reasonLabel(r.reason)} sub={`Sent ${shortDate(new Date(r.sent_at))}`}
                right={<Chip title={st.label} live={st.live} outline={st.outline} />} />;
            })}
          </GlassList>
        </Rise>
      )}
    </Screen>
  );
}
