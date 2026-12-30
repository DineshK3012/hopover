import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';

import { blockedPeople, unblock, type Blocked } from '@/lib/safety';
import { shortDate } from '@/lib/time';
import { BackHeader, Btn, C, CircleIcon, EmptyState, ErrorText, font, GlassList, ListRow, Loading, Rise, Screen, Small, Title } from '@/ui/kit';

// Kit board "Blocked people" (HOP-090). Photos stay closed after a block, so rows show initials.
export default function BlockedPeople() {
  const [rows, setRows] = useState<Blocked[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const load = useCallback(() => { blockedPeople().then(setRows).catch((e: Error) => { setError(e.message); setRows([]); }); }, []);
  useFocusEffect(useCallback(() => { Promise.resolve().then(load); }, [load]));

  async function undo(b: Blocked) {
    setBusy(b.block_id); setError(null);
    try { await unblock(b.block_id); load(); } catch (e) { setError((e as Error).message); }
    setBusy(null);
  }

  return (
    <Screen header={<BackHeader onBack={() => router.back()} />}>
      <Rise><Title parts="Blocked people" /></Rise>
      <Rise d={1}><Small style={{ marginTop: 6 }}>They can’t see you on any trip, in either mode. Unblocking doesn’t notify them.</Small></Rise>
      {error ? <View style={{ marginTop: 12 }}><ErrorText>{error}</ErrorText></View> : null}
      {rows === null ? <Loading /> : rows.length === 0 ? (
        <EmptyState title="No one" accent="blocked" body="Block someone from their profile or a chat and they’ll show up here."
          art={<CircleIcon name="block" />} />
      ) : (
        <Rise d={2} style={{ marginTop: 18 }}>
          <GlassList>
            {rows.map((b) => (
              <ListRow key={b.block_id} title={b.first_name} sub={`Blocked ${shortDate(new Date(b.blocked_at), true)}`}
                lead={<View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: C.glass2, alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ fontFamily: font.semibold, fontSize: 15, color: '#fff' }}>{b.first_name.charAt(0)}</Text>
                </View>}
                right={<Btn title="Unblock" kind="glass" sm onPress={() => undo(b)} busy={busy === b.block_id} />} />
            ))}
          </GlassList>
        </Rise>
      )}
    </Screen>
  );
}
