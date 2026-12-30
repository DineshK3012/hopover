import * as Clipboard from 'expo-clipboard';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Share, Text, View } from 'react-native';

import { useMe } from '@/lib/me';
import { myShare, shareMeetup, stopSharing, type Meetup } from '@/lib/meetups';
import { clockAt } from '@/lib/time';

import { Avatar, Btn, C, Chip, ErrorText, font, Glass, IconBtn, Label, LiveDot, Mono, SheetFrame, Small } from './kit';

/**
 * Kit board "Share-meetup" (HOP-082): a link for someone you trust. It goes out through the phone's own
 * share sheet (WhatsApp, Messages…), so the app needs no access to contacts.
 */
export function ShareSheet({ visible, meetup, onClose }: { visible: boolean; meetup: Meetup; onClose: () => void }) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      {visible ? <Sheet meetup={meetup} onClose={onClose} /> : null}
    </Modal>
  );
}

function Sheet({ meetup: m, onClose }: { meetup: Meetup; onClose: () => void }) {
  const { me } = useMe();
  const myName = me && me.has_account ? me.first_name : 'I';
  // undefined while loading; null when no link is on. Opening the sheet only looks: a link is turned on by
  // Copy or Share, never by opening it.
  const [url, setUrl] = useState<string | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => { myShare(m.meetup_id).then(setUrl).catch((e: Error) => { setError(e.message); setUrl(null); }); }, [m.meetup_id]);
  async function ensureLink() {
    if (url) return url;
    const u = await shareMeetup(m.meetup_id);
    setUrl(u);
    return u;
  }
  async function copy() {
    setError(null);
    try { await Clipboard.setStringAsync(await ensureLink()); setCopied(true); } catch (e) { setError((e as Error).message); }
  }
  async function share() {
    setError(null);
    try {
      const u = await ensureLink();
      await Share.share({ message: `I’m meeting ${m.other.first_name} at ${m.venue.name}, Zone ${m.venue.zone_code}, at ${clockAt(m.starts_at, m.tz)}. You can see where here until it ends: ${u}` });
    } catch (e) { setError((e as Error).message); }
  }
  async function stop() {
    setError(null);
    try { await stopSharing(m.meetup_id); setUrl(null); setCopied(false); } catch (e) { setError((e as Error).message); }
  }

  return (
    <SheetFrame onClose={onClose}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text accessibilityRole="header" style={{ flex: 1, fontFamily: font.semibold, fontSize: 18, color: '#fff' }}>Share your meetup with someone you trust</Text>
        <IconBtn name="close" label="Close" onPress={onClose} />
      </View>
      <Label>What they’ll see</Label>
      <Glass r={20} style={{ padding: 14, gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={{ flexDirection: 'row' }}>
            <Avatar uri={m.me.photoUrl} size={30} label="You" />
            <View style={{ marginLeft: -8 }}><Avatar uri={m.other.photoUrl} size={30} label={m.other.first_name} /></View>
          </View>
          <Text style={{ fontFamily: font.semibold, fontSize: 15, color: '#fff' }}>{myName} is meeting {m.other.first_name}</Text>
        </View>
        <Fact k="Where" v={`${m.venue.name} · Zone ${m.venue.zone_code}`} />
        <Fact k="When" v={`${clockAt(m.starts_at, m.tz)} – ${clockAt(m.ends_by, m.tz)}`} mono />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Small>Link</Small>
          {url ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><LiveDot /><Small style={{ color: '#fff' }}>Live until the meetup ends</Small></View>
            : <Chip title="Not shared" outline />}
        </View>
      </Glass>
      <Small>No photos or phone numbers, and the faces above aren’t shown on the page.</Small>
      {error ? <ErrorText>{error}</ErrorText> : null}
      {url === undefined ? <ActivityIndicator color="#fff" /> : (
        <>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Btn title={copied ? 'Copied' : 'Copy link'} icon={copied ? 'check' : 'share'} kind="glass" style={{ flex: 1 }} onPress={copy} />
            <Btn title="Share" icon="send" style={{ flex: 1 }} onPress={share} />
          </View>
          {url ? <Btn title="Stop sharing" kind="ghost" sm onPress={stop} /> : null}
        </>
      )}
      <Small style={{ textAlign: 'center' }}>They won’t need the app.</Small>
    </SheetFrame>
  );
}

function Fact({ k, v, mono }: { k: string; v: string; mono?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12, borderTopWidth: 1, borderColor: C.line1, paddingTop: 8 }}>
      <Small>{k}</Small>
      {mono ? <Mono style={{ fontSize: 13 }}>{v}</Mono> : <Text style={{ fontFamily: font.medium, fontSize: 14, color: '#fff' }}>{v}</Text>}
    </View>
  );
}
