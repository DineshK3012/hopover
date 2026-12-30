'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { supabase } from '@/lib/supabase';

type Step = 'email' | 'code' | 'enroll' | 'verify';

// Staff sign-in: an email code, then an authenticator app (set up on first sign-in). Staff are added by
// an admin; this page never creates accounts.
export default function Login() {
  const router = useRouter();
  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [factor, setFactor] = useState<string | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Already signed in with one factor (or a page sent you back here): go straight to the second.
  useEffect(() => { void supabase.auth.getSession().then(({ data }) => { if (data.session) void secondFactor(); }); }, []);  // eslint-disable-line react-hooks/exhaustive-deps

  async function secondFactor() {
    const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aal?.currentLevel === 'aal2') { router.replace('/'); return; }
    const { data } = await supabase.auth.mfa.listFactors();
    const totp = data?.totp?.find((f) => f.status === 'verified');
    if (totp) { setFactor(totp.id); setStep('verify'); return; }
    // An earlier set-up that wasn't finished: remove it, so unfinished ones don't pile up to the limit.
    for (const f of data?.all ?? []) {
      if (f.factor_type === 'totp' && f.status === 'unverified') await supabase.auth.mfa.unenroll({ factorId: f.id });
    }
    const { data: en, error: e } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: `Hopover ${Date.now()}` });
    if (e || !en) { setError('Couldn’t start authenticator set-up. Try again.'); return; }
    setFactor(en.id); setQr(en.totp.qr_code); setSecret(en.totp.secret); setStep('enroll');
  }

  async function run(job: () => Promise<void>) {
    setBusy(true); setError(null);
    try { await job(); } catch (e) { setError((e as Error).message); }
    setBusy(false); setCode('');
  }

  const sendCode = () => run(async () => {
    const { error: e } = await supabase.auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: false } });
    if (e) throw new Error('That email isn’t set up for the console.');
    setStep('code');
  });
  const checkCode = () => run(async () => {
    const { error: e } = await supabase.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'email' });
    if (e) throw new Error('That code didn’t work. Check it or send a new one.');
    await secondFactor();
  });
  const checkTotp = () => run(async () => {
    if (!factor) return;
    const { error: e } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor, code: code.trim() });
    if (e) throw new Error('That authenticator code didn’t work. Use the newest one.');
    router.replace('/');
  });

  return (
    <main className="center">
      <div className="brand"><b>h</b> hopover <span className="muted">Admin</span></div>
      {step === 'email' ? (
        <form onSubmit={(e) => { e.preventDefault(); void sendCode(); }}>
          <h1>Staff sign-in</h1>
          <p className="muted">We’ll email you a 6-digit code.</p>
          <label htmlFor="email">Work email</label>
          <input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <p><button className="btn" disabled={busy || !email.trim()}>Send code</button></p>
        </form>
      ) : step === 'code' ? (
        <form onSubmit={(e) => { e.preventDefault(); void checkCode(); }}>
          <h1>Check your email</h1>
          <p className="muted">Enter the code sent to {email}.</p>
          <label htmlFor="code">Email code</label>
          <input id="code" className="mono" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
          <p><button className="btn" disabled={busy || code.length !== 6}>Continue</button>{' '}
            <button type="button" className="btn ghost" onClick={() => setStep('email')}>Use another email</button></p>
        </form>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); void checkTotp(); }}>
          <h1>{step === 'enroll' ? 'Set up your authenticator' : 'Authenticator code'}</h1>
          {step === 'enroll' ? (
            <>
              <p className="muted">Staff accounts need a second step every time. Scan this with an authenticator app, then enter its code.</p>
              {/* eslint-disable-next-line @next/next/no-img-element -- a data-URL QR code, not a site image */}
              {qr ? <img src={qr} alt="Authenticator set-up code" width={180} height={180} style={{ background: '#fff', borderRadius: 12, padding: 8 }} /> : null}
              {secret ? <p className="muted">Or enter this key: <span className="mono">{secret}</span></p> : null}
            </>
          ) : <p className="muted">Open your authenticator app and enter the 6-digit code for Hopover.</p>}
          <label htmlFor="totp">Authenticator code</label>
          <input id="totp" className="mono" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
          <p><button className="btn" disabled={busy || code.length !== 6}>Confirm</button>{' '}
            <button type="button" className="btn ghost" onClick={() => void supabase.auth.signOut().then(() => { setStep('email'); setFactor(null); })}>Start again</button></p>
        </form>
      )}
      {error ? <div className="error" role="alert">{error}</div> : null}
    </main>
  );
}
