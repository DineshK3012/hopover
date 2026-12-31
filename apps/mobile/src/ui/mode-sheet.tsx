import { useState } from 'react';
import { Modal, Text, View } from 'react-native';

import { setLiveIntents, type Intent } from '@/lib/api';
import { INTENT, INTENTS } from '@/lib/intents';
import { useMe } from '@/lib/me';

import { Btn, ErrorText, font, GlassList, IconBtn, ListRow, SheetFrame, Small, Tile, Toggle } from './kit';

/**
 * Kit board "Mode-switch" (HOP-053): which modes this trip is live in. Pausing a mode here is for
 * this trip only; "Show me" in Settings is the lasting switch, so a profile turned off there stays off.
 */
export function ModeSheet({ visible, live, onClose, onChanged }: {
  visible: boolean; live: Intent[]; onClose: () => void; onChanged: (live: Intent[]) => void;
}) {
  const { me } = useMe();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const profiles = me && me.has_account ? me.profiles : [];
  const profile = (i: Intent) => profiles.find((p) => p.intent === i);
  // Can go live: shown in Settings and complete (the server checks the same).
  const ready = (i: Intent) => { const p = profile(i); return !!p && p.visible && p.ready; };

  async function apply(next: Intent[]) {
    setBusy(true); setError(null);
    try { onChanged(await setLiveIntents(next)); } catch (e) { setError((e as Error).message); }
    setBusy(false);
  }

  const canBoth = INTENTS.some((i) => !live.includes(i)) && INTENTS.every(ready);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <SheetFrame onClose={onClose}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' }}>
          <View style={{ flex: 1 }}>
            <Text accessibilityRole="header" style={{ fontFamily: font.semibold, fontSize: 20, color: '#fff' }}>Your modes on this trip</Text>
            <Small style={{ marginTop: 2 }}>Pause one and its people stop seeing you until you turn it back on.</Small>
          </View>
          <IconBtn name="close" label="Close" onPress={onClose} />
        </View>
        <GlassList>
          {INTENTS.map((i) => {
            const on = live.includes(i);
            const p = profile(i);
            const sub = !p ? 'No profile yet' : !p.visible ? 'Turned off in Settings' : !p.ready ? 'Profile not finished'
              : on ? 'Live on this trip' : 'Paused on this trip';
            return (
              <ListRow key={i} lead={<Tile icon={INTENT[i].icon} on={on} size={40} />} title={INTENT[i].title} sub={sub}
                right={<Toggle value={on} label={`${INTENT[i].title} on this trip`} disabled={busy || (on ? live.length < 2 : !ready(i))}
                  onChange={(v) => apply(v ? [...live, i] : live.filter((x) => x !== i))} />} />
            );
          })}
        </GlassList>
        {error ? <ErrorText>{error}</ErrorText> : null}
        {canBoth ? <Btn title="Go live in both" busy={busy} onPress={() => apply(INTENTS)} /> : null}
      </SheetFrame>
    </Modal>
  );
}
