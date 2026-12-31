'use client';
import { useCallback, useEffect, useRef, useState } from 'react';

import {
  checkVoucher, claim, clock, counter, inr, outlets as loadOutlets, preview, redeem, tillName, today as loadToday, voidRedemption,
  type Checked, type Outlet, type Redeemed, type TodayRow,
} from '@/lib/counter';
import { useAction } from '@/lib/useAction';

// The counter (kit boards "Partner-redeem" and "Partner-redeem-confirm", HOP-133/134): sign in with an
// email code, scan or type the guest's code, enter the bill, confirm, then apply the named discount on
// your own till. Target: under 15 seconds. A redemption can be voided for 10 minutes.
export default function Counter() {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  useEffect(() => {
    void counter.auth.getSession().then(({ data }) => setSignedIn(!!data.session));
    const { data } = counter.auth.onAuthStateChange((_e, s) => setSignedIn(!!s));
    return () => data.subscription.unsubscribe();
  }, []);
  return (
    <main className="counter">
      <div className="brand"><b>h</b> hopover <span className="muted">Partners</span></div>
      {signedIn === null ? <p className="muted">Loading…</p> : signedIn ? <Desk /> : <SignIn />}
    </main>
  );
}

function SignIn() {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const { busy, error, run: go } = useAction();

  return sent ? (
    <form onSubmit={(e) => { e.preventDefault(); void go(async () => {
      const { error: err } = await counter.auth.verifyOtp({ email: email.trim(), token: code, type: 'email' });
      if (err) throw new Error('That code didn’t work. Check it or send a new one.');
    }); }}>
      <h1>Check your email</h1>
      <p className="muted">Enter the code sent to {email}.</p>
      <label htmlFor="code">Email code</label>
      <input id="code" className="mono" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
      <p><button className="btn" disabled={busy || code.length !== 6}>Sign in</button>{' '}
        <button type="button" className="btn ghost" onClick={() => { setSent(false); setCode(''); }}>Use another email</button></p>
      {error ? <div className="error" role="alert">{error}</div> : null}
    </form>
  ) : (
    <form onSubmit={(e) => { e.preventDefault(); void go(async () => {
      const { error: err } = await counter.auth.signInWithOtp({ email: email.trim() });
      if (err) throw new Error('Couldn’t send a code. Check the email and try again.');
      setSent(true);
    }); }}>
      <h1>Redeem at the counter</h1>
      <p className="muted">Sign in with the email your manager added. We’ll send a 6-digit code.</p>
      <label htmlFor="email">Email</label>
      <input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
      <p><button className="btn" disabled={busy || !email.trim()}>Send code</button></p>
      {error ? <div className="error" role="alert">{error}</div> : null}
    </form>
  );
}

function Desk() {
  const [list, setList] = useState<Outlet[] | null>(null);
  const [venue, setVenue] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    // An invite becomes a role here, on the first sign-in. Wait for the session first: right after the
    // code is accepted, the sign-in event can arrive before the token is stored.
    (async () => {
      await counter.auth.getSession();
      await claim();
      const o = await loadOutlets();
      if (!live) return;
      setList(o); setVenue((v) => v ?? (o.length === 1 ? o[0]!.venue_id : null));
    })().catch((e: Error) => { if (live) setError(e.message); });
    return () => { live = false; };
  }, []);
  const out = () => void counter.auth.signOut();

  if (error) return <><div className="error" role="alert">{error}</div><button className="btn ghost" onClick={out}>Sign out</button></>;
  if (!list) return <p className="muted">Loading…</p>;
  if (!list.length) return <><h1>No places yet</h1><p className="muted">This email isn’t set up at any place. Ask your manager to add it.</p><button className="btn ghost" onClick={out}>Sign out</button></>;
  const here = list.find((o) => o.venue_id === venue);
  if (!here) {
    return (<><h1>Pick your counter</h1>{list.map((o) => (
      <button key={o.venue_id} className="choice" style={{ display: 'block', width: '100%', marginTop: 8 }} onClick={() => setVenue(o.venue_id)}>
        {o.name}<small>{o.partner} · Zone {o.zone_code}</small></button>))}</>);
  }
  return <Redeem outlet={here} onSwitch={list.length > 1 ? () => setVenue(null) : undefined} onOut={out} />;
}

function Redeem({ outlet, onSwitch, onOut }: { outlet: Outlet; onSwitch?: () => void; onOut: () => void }) {
  const [rows, setRows] = useState<TodayRow[]>([]);
  const [typed, setTyped] = useState('');
  const [checked, setChecked] = useState<Checked | null>(null);
  const [bill, setBill] = useState('');
  const [done, setDone] = useState<Redeemed | null>(null);
  const [scanning, setScanning] = useState(false);
  const [sums, setSums] = useState<{ discount: number | null; pays: number | null } | null>(null);
  const { busy, error, run: go } = useAction();

  const refresh = useCallback(() => loadToday(outlet.venue_id).then(setRows).catch(() => undefined), [outlet.venue_id]);
  useEffect(() => { void refresh(); }, [refresh]);
  const check = (value: string) => go(async () => { setChecked(await checkVoucher(value, outlet.venue_id)); setTyped(''); setBill(''); setDone(null); setSums(null); });
  const billN = bill.trim() ? Number(bill) : null;
  const needsBill = checked && (checked.value_type === 'percent' || checked.value_type === 'fixed_price');
  // The server works out the discount (the same sum the redemption makes), a moment after the bill is typed.
  const voucherId = checked?.voucher_id;
  useEffect(() => {
    if (!voucherId) return;
    const t = setTimeout(() => { preview(voucherId, outlet.venue_id, billN).then(setSums).catch(() => setSums(null)); }, 250);
    return () => clearTimeout(t);
  }, [voucherId, outlet.venue_id, billN]);
  const d = sums?.discount ?? null;
  const live = rows.filter((r) => !r.voided);

  return (
    <>
      <div className="head" style={{ marginBottom: 12 }}>
        <div><h1 style={{ marginBottom: 0 }}>{outlet.name}</h1><span className="muted">Zone {outlet.zone_code} · {live.length} today</span></div>
        <div style={{ display: 'flex', gap: 6 }}>{onSwitch ? <button className="btn ghost sm" onClick={onSwitch}>Switch</button> : null}
          <button className="btn ghost sm" onClick={onOut}>Sign out</button></div>
      </div>

      {done ? (
        <div className="card">
          <h2>Redeemed · {done.ref}</h2>
          <p style={{ margin: 0 }}>{done.discount != null ? `${inr(done.discount)} off.` : done.offer_title}{done.pays != null ? ` Guest pays you ${inr(done.pays)}.` : ''}</p>
          <p className="muted">The guest’s phone shows it too. Made a mistake? Void it below within 10 minutes.</p>
          <button className="btn" onClick={() => setDone(null)}>Next guest</button>
        </div>
      ) : checked ? (
        <form className="card" onSubmit={(e) => { e.preventDefault(); void go(async () => {
          setDone(await redeem(checked.voucher_id, outlet.venue_id, billN)); setChecked(null); await refresh();
        }); }}>
          <span className="pill on">Code OK · {checked.ref}</span>
          <h2 style={{ marginTop: 10 }}>{checked.for_two ? 'Meetup perk for 2' : 'Traveller offer'} · {checked.title}</h2>
          <p className="muted" style={{ marginTop: 0 }}>{checked.terms}{checked.max_discount != null ? ` · up to ${inr(checked.max_discount)} off` : ''} · valid until {clock(checked.ends_at, checked.tz)}</p>
          {needsBill || checked.min_spend != null ? (<>
            <label htmlFor="bill">Bill before the discount (₹)</label>
            <input id="bill" className="mono" inputMode="decimal" autoFocus value={bill} onChange={(e) => setBill(e.target.value.replace(/[^\d.]/g, ''))} />
          </>) : null}
          <ul className="trail" style={{ marginTop: 12 }}>
            <li style={{ justifyContent: 'space-between' }}><span>Discount</span><span className="mono">{d != null ? `−${inr(d)}` : checked.value_type === 'freebie' ? checked.title : '—'}</span></li>
            {billN != null && sums?.pays != null ? <li style={{ justifyContent: 'space-between' }}><b>Guest pays you</b><b className="mono">{inr(sums.pays)}</b></li> : null}
          </ul>
          <p>On your till, apply the discount named <b className="mono">{tillName(checked)}</b>, then take payment as usual.</p>
          <p style={{ display: 'flex', gap: 8 }}>
            <button className="btn" disabled={busy || (!!needsBill && !(billN && billN > 0))}>Confirm redemption</button>
            <button type="button" className="btn ghost" onClick={() => setChecked(null)}>Cancel</button>
          </p>
        </form>
      ) : (
        <div className="card">
          {scanning ? <Scanner onCode={(v) => { setScanning(false); void check(v); }} onClose={() => setScanning(false)} />
            : canScan() ? <p><button className="btn" onClick={() => setScanning(true)}>Scan the guest’s code</button></p> : null}
          <form onSubmit={(e) => { e.preventDefault(); void check(typed); }}>
            <label htmlFor="typed">Or type the 6 characters on their screen</label>
            <input id="typed" className="mono" autoCapitalize="characters" autoComplete="off" maxLength={6} value={typed}
              style={{ fontSize: 24, letterSpacing: '0.3em', textTransform: 'uppercase' }} onChange={(e) => setTyped(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} />
            <p><button className="btn ghost" disabled={busy || typed.length !== 6}>Check code</button></p>
          </form>
        </div>
      )}
      {error ? <div className="error" role="alert">{error}</div> : null}

      <h2 style={{ marginTop: 22 }}>Today</h2>
      {rows.length ? <ul className="trail">{rows.map((r) => <Row key={r.redemption_id} r={r} onVoided={async () => { setDone(null); await refresh(); }} />)}</ul>
        : <p className="muted">No redemptions yet today.</p>}
    </>
  );
}

function Row({ r, onVoided }: { r: TodayRow; onVoided: () => Promise<void> }) {
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState('');
  const { busy, error, run } = useAction();
  const undo = () => run(async () => { await voidRedemption(r.redemption_id, reason); setAsking(false); await onVoided(); });
  return (
    <li style={{ flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, textDecoration: r.voided ? 'line-through' : undefined }}>
        <span><span className="mono muted">{clock(r.at)}</span> {r.title} <span className="mono">{r.discount != null ? `−${inr(r.discount)}` : ''} {r.ref}</span>
          {r.voided ? <span className="muted"> · voided</span> : null}</span>
        {r.can_void && !asking ? <button className="btn ghost sm" onClick={() => setAsking(true)}>Void</button> : null}
      </div>
      {asking ? (
        <form style={{ display: 'flex', gap: 8 }} onSubmit={(e) => { e.preventDefault(); void undo(); }}>
          <input aria-label="Why are you voiding this?" placeholder="Why? For example, wrong bill" value={reason} onChange={(e) => setReason(e.target.value)} autoFocus />
          <button className="btn sm" disabled={busy || !reason.trim()}>Void</button>
          <button type="button" className="btn ghost sm" onClick={() => setAsking(false)}>Keep</button>
        </form>
      ) : null}
      {error ? <span className="muted">{error}</span> : null}
    </li>
  );
}

// Camera scanning where the browser can read QR codes (BarcodeDetector); otherwise staff type the code.
type Detector = { detect: (v: HTMLVideoElement) => Promise<{ rawValue: string }[]> };
const canScan = () => typeof window !== 'undefined' && 'BarcodeDetector' in window && !!navigator.mediaDevices;
function Scanner({ onCode, onClose }: { onCode: (v: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const found = useRef(onCode);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { found.current = onCode; }, [onCode]);
  useEffect(() => {
    let stream: MediaStream | null = null; let stop = false;
    const Ctor = (window as unknown as { BarcodeDetector: new (o: { formats: string[] }) => Detector }).BarcodeDetector;
    const detector = new Ctor({ formats: ['qr_code'] });
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        if (!video.current) return;
        video.current.srcObject = stream; await video.current.play();
        while (!stop) {
          const codes = await detector.detect(video.current).catch(() => []);
          const hit = codes.find((f) => f.rawValue.startsWith('HOP1:'));
          if (hit) { found.current(hit.rawValue); return; }
          await new Promise((r) => setTimeout(r, 250));
        }
      } catch { setError('The camera isn’t available. Type the code instead.'); }
    })();
    return () => { stop = true; stream?.getTracks().forEach((t) => t.stop()); };
  }, []);
  return (
    <div>
      <video ref={video} muted playsInline style={{ width: '100%', borderRadius: 14, background: '#000' }} />
      {error ? <p className="muted">{error}</p> : <p className="muted">Point at the guest’s Hopover code.</p>}
      <button className="btn ghost sm" onClick={onClose}>Stop camera</button>
    </div>
  );
}
