import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { cardLine, type Message } from '@/lib/chat';
import { acceptMeetup, isStale, type Meetup } from '@/lib/meetups';
import { openMeetup } from '@/lib/routes';
import { hhmm } from '@/lib/time';

import { Btn, Chip, font, Glass, Small, Tile } from './kit';
import { placeIcon } from './meetup-sheet';

/**
 * A meetup card in the chat. Only cards for the open meetup's current version are live; of those, the
 * newest says what to do: answer (Accept / Suggest another), wait, or view the confirmed meetup.
 * Older cards stay as a dimmed record.
 */
export function MeetupCard({ m, current, name, onChange, onRefresh }: {
  m: Message; current: Meetup | null; name: string; onChange: () => void; onRefresh: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const p = m.payload ?? {};
  const event = p.event ?? 'proposed';
  const live = current && current.meetup_id === p.meetup_id && current.version === p.version
    // once confirmed, the confirmation card speaks for the meetup and the suggestion becomes history
    && !(current.state === 'confirmed' && event !== 'confirmed') ? current : null;
  const action = !live ? null
    : live.state === 'proposed' ? (live.mine ? 'waiting' : 'answer')
    : live.state === 'confirmed' ? 'view' : null;
  const sub = live
    ? `${live.state === 'confirmed' ? 'Confirmed · ' : ''}${hhmm(new Date(live.starts_at))} · ${live.walk_min} min walk${live.venue.landmark ? ` · ${live.venue.landmark}` : ''}`
    : event === 'cancelled' ? null : 'No longer current';

  async function accept() {
    if (!live) return;
    setBusy(true); setNote(null);
    try { await acceptMeetup(live); onRefresh(); openMeetup(live.meetup_id); }
    catch (e) { setNote((e as Error).message); if (isStale(e)) onRefresh(); }
    setBusy(false);
  }

  return (
    <View style={{ alignItems: m.mine ? 'flex-end' : 'flex-start', marginVertical: 4 }}>
      <Glass r={20} style={{ width: '86%', padding: 14, gap: 10, opacity: live || event === 'cancelled' ? 1 : 0.55,
        borderStyle: event === 'cancelled' ? 'dashed' : 'solid' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Tile icon={event === 'cancelled' ? 'close' : live ? placeIcon(live.venue.category) : 'coffee'} on={action === 'view'} size={40} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: font.semibold, fontSize: 15, color: '#fff' }}>{cardLine(m.mine ? 'You' : name, m.body)}</Text>
            {sub ? <Small>{sub}</Small> : null}
          </View>
        </View>
        {action === 'answer' ? (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Btn title="Accept" sm onPress={accept} busy={busy} style={{ flex: 1 }} />
            <Btn title="Suggest another" kind="glass" sm onPress={onChange} style={{ flex: 1 }} />
          </View>
        ) : null}
        {action === 'waiting' ? <Chip title={`Waiting for ${name}`} icon="clock" outline /> : null}
        {action === 'view' ? <Btn title="View meetup" icon="pin" kind="glass" sm onPress={() => openMeetup(live!.meetup_id)} /> : null}
        {note ? <Small style={{ color: '#fff' }}>{note}</Small> : null}
      </Glass>
    </View>
  );
}

/** The row above the composer: suggest a meetup, or jump to the confirmed one. */
export function MeetupBar({ current, onSuggest }: { current: Meetup | null; onSuggest: () => void }) {
  if (current?.state === 'confirmed') {
    return (
      <Pressable accessibilityRole="button" onPress={() => openMeetup(current.meetup_id)} style={{ paddingHorizontal: 12, paddingBottom: 6 }}>
        <Chip title={`Meetup · ${current.venue.name} · ${hhmm(new Date(current.starts_at))}`} icon="pin" on h={36} />
      </Pressable>
    );
  }
  if (current) return null;
  return (
    <View style={{ paddingHorizontal: 12, paddingBottom: 6, flexDirection: 'row' }}>
      <Chip title="Suggest a meetup" icon="coffee" h={36} onPress={onSuggest} />
    </View>
  );
}
