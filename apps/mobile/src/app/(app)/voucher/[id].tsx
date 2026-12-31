import { usePreventScreenCapture } from 'expo-screen-capture';
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

import { useAuth } from '@/lib/auth';
import { listen } from '@/lib/chat';
import { codeAt, inr, limits, STEP_MS, voucher as getVoucher, voucherKey, type Voucher } from '@/lib/perks';
import { openChat } from '@/lib/routes';
import { clockAt } from '@/lib/time';
import { BackHeader, Btn, C, Chip, CircleIcon, CodeCells, ErrorText, Fact, font, Glass, Label, Loading, Mono, Note, Rise, Screen, Small, useBack } from '@/ui/kit';
import { mmss } from '@/ui/trip-bits';

// Kit boards "Voucher" and "Voucher-redeemed" (HOP-122, HOP-123).
export default function VoucherScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [v, setV] = useState<Voucher | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => { getVoucher(id).then((x) => { setV(x); setError(null); }).catch((e: Error) => setError(e.message)); }, [id]);
  useEffect(load, [load]);
  // The counter's redemption (or a void) adds or removes an inbox item, and that hint arrives here.
  const uid = useAuth().session?.user.id;
  useEffect(() => (uid ? listen(`user:${uid}`, { inbox: load }) : undefined), [uid, load]);

  const close = useBack('/perks');
  if (!v) return <Screen header={<BackHeader onBack={close} />}>{error ? <ErrorText>{error}</ErrorText> : <Loading />}</Screen>;
  return v.state === 'redeemed' && v.redemption ? <Redeemed v={v} onClose={close} /> : <Live v={v} onClose={close} />;
}

function Live({ v, onClose }: { v: Voucher; onClose: () => void }) {
  const usable = v.state === 'issued' && new Date(v.ends_at) > new Date();
  const window = `${clockAt(v.opens_at, v.tz)}–${clockAt(v.ends_at, v.tz)}`;
  const small = limits(v);
  return (
    <Screen header={<BackHeader onBack={onClose} title={v.kind === 'meetup' ? 'Meetup perk' : 'Your perk'} />}>
      <Rise>
        <Glass strong rim r={30} style={{ padding: 18, gap: 16, marginTop: 6, alignItems: 'center' }}>
          <Label style={{ letterSpacing: 1.2, textTransform: 'uppercase' }}>{v.for_two ? 'Hopover offer for 2' : 'Hopover offer for you'}</Label>
          <View style={{ alignItems: 'center', gap: 4 }}>
            <Text style={{ fontFamily: font.semibold, fontSize: 28, letterSpacing: -0.6, color: '#fff', textAlign: 'center' }}>{v.title}</Text>
            <Small style={{ textAlign: 'center' }}>{v.venue.name} · Zone {v.venue.zone_code} · {window}{small ? ` · ${small}` : ''}</Small>
          </View>
          {usable ? <Code v={v} />
            : <Chip title={v.state === 'voided' ? 'Cancelled with the meetup' : 'Expired'} outline />}
        </Glass>
      </Rise>
      {usable ? <Rise d={1} style={{ marginTop: 16, gap: 10 }}>
        <Note icon="info">Show this to the cashier. They scan it or type the code. {v.terms}</Note>
        <Note icon="lock">No name or photo is on this code, and it changes every 30 seconds, so a screenshot won’t work.</Note>
      </Rise> : null}
    </Screen>
  );
}

// The QR and the 6 characters for the current 30-second step, on the server's clock. They only redraw
// when the step changes; the countdown under them keeps its own one-second clock.
function Code({ v }: { v: Voucher }) {
  usePreventScreenCapture('voucher');
  const [key, setKey] = useState<{ key: string; offset: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [step, setStep] = useState<number | null>(null);
  const [code, setCode] = useState<string | null>(null);

  useEffect(() => {
    voucherKey(v.voucher_id)
      .then((k) => {
        const offset = new Date(k.server_now).getTime() - Date.now();
        setKey({ key: k.key, offset }); setStep(Math.floor((Date.now() + offset) / STEP_MS)); setError(null);
      })
      .catch((e: Error) => setError(e.message));
  }, [v.voucher_id, attempt]);
  // Opened before the window: ask again the moment it opens.
  useEffect(() => {
    const wait = new Date(v.opens_at).getTime() - Date.now();
    if (!error || wait <= 0) return;
    const t = setTimeout(() => setAttempt((a) => a + 1), wait + 1000);
    return () => clearTimeout(t);
  }, [error, v.opens_at]);
  // Move to the next step at each 30-second boundary of the server's clock.
  useEffect(() => {
    if (!key) return;
    const now = Date.now() + key.offset;
    const t = setTimeout(() => setStep(Math.floor((Date.now() + key.offset) / STEP_MS)), STEP_MS - (now % STEP_MS) + 50);
    return () => clearTimeout(t);
  }, [key, step]);
  useEffect(() => { if (key && step != null) codeAt(key.key, step).then(setCode); }, [key, step]);

  if (error) {
    const opens = new Date(v.opens_at) > new Date() ? ` It opens at ${clockAt(v.opens_at, v.tz)}.` : '';
    return <Small style={{ textAlign: 'center' }}>{error}{opens}</Small>;
  }
  if (!code || !key) return <Loading />;
  return (
    <View style={{ alignItems: 'center', gap: 16, alignSelf: 'stretch' }}>
      <View accessible accessibilityLabel="Voucher QR code" style={{ padding: 14, borderRadius: 22, backgroundColor: '#fff' }}>
        <QRCode value={`HOP1:${v.voucher_id}:${code}`} size={180} color="#000" backgroundColor="#fff" />
      </View>
      <CodeCells value={code} />
      <NextCode offset={key.offset} tz={v.tz} />
    </View>
  );
}

function NextCode({ offset, tz }: { offset: number; tz: string }) {
  const [now, setNow] = useState(() => Date.now() + offset);
  useEffect(() => { const t = setInterval(() => setNow(Date.now() + offset), 1000); return () => clearInterval(t); }, [offset]);
  return <Mono style={{ fontSize: 13, color: C.text2 }}>New code in {mmss(STEP_MS - (now % STEP_MS))} · server time {clockAt(new Date(now).toISOString(), tz)}</Mono>;
}

function Redeemed({ v, onClose }: { v: Voucher; onClose: () => void }) {
  const r = v.redemption!;
  return (
    <Screen header={<BackHeader onBack={onClose} />}
      footer={v.match_id ? <Btn title="Back to chat" icon="chat" onPress={() => openChat(v.match_id!)} /> : <Btn title="Done" onPress={onClose} />}>
      <Rise style={{ alignItems: 'center', gap: 12, marginTop: 24 }}>
        <CircleIcon name="check" size={72} />
        <Text style={{ fontFamily: font.semibold, fontSize: 28, letterSpacing: -0.6, color: '#fff' }}>Redeemed</Text>
        <Small style={{ textAlign: 'center' }}>{r.discount != null ? `${inr(r.discount)} off at ${v.venue.name}.` : `${v.title} at ${v.venue.name}.`}</Small>
      </Rise>
      {r.bill != null ? (
        <Rise d={1}>
          <Glass strong rim r={24} style={{ marginTop: 24, padding: 18, gap: 12 }}>
            <Fact k="Bill" v={inr(r.bill)} />
            <Fact k={v.title} v={r.discount != null ? `−${inr(r.discount)}` : '—'} />
            <View style={{ height: 1, backgroundColor: C.line1 }} />
            <Fact k="You pay at the counter" v={inr(r.pays ?? r.bill)} strong />
          </Glass>
        </Rise>
      ) : null}
      <Rise d={2} style={{ alignItems: 'center', gap: 6, marginTop: 18 }}>
        <Mono style={{ fontSize: 13, color: C.text2 }}>Redeemed {clockAt(r.at, v.tz)} · ref {v.ref}</Mono>
        {v.other_name ? <Small>{v.other_name} sees this too. One perk per meetup.</Small> : null}
      </Rise>
    </Screen>
  );
}

