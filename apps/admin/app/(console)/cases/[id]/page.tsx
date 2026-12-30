'use client';
import Link from 'next/link';
import { use, useCallback, useEffect, useState } from 'react';

import { useNow } from '@/components/useNow';
import { caseDetail, casePhotos, clock, decide, dismiss, REASONS, takeCase, timeLeft, type CaseDetail, type Decision } from '@/lib/staff';

const CHOICES: { v: Decision | 'dismiss'; l: string; s: string }[] = [
  { v: 'warn', l: 'Warn', s: 'A notice; nothing changes' },
  { v: 'hide_content', l: 'Hide content', s: 'Removes the reported photos and prompts' },
  { v: 'suspend', l: 'Suspend 7 days', s: 'Can’t use the app; ends by itself' },
  { v: 'ban', l: 'Ban account', s: 'Account and phone, for good' },
  { v: 'restore', l: 'Restore', s: 'Lifts a hold or a suspension' },
  { v: 'dismiss', l: 'No action', s: 'Closes the case, lifts the hold' },
  { v: 'escalate_legal', l: 'Escalate to legal', s: 'Keeps the case open for the legal process' },
];

// Kit board "Admin-case": the account, only the attached evidence, a reasoned decision, the audit trail.
export default function CasePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const now = useNow();
  const [c, setC] = useState<CaseDetail | null>(null);
  const [photos, setPhotos] = useState<string[] | null>(null);
  const [choice, setChoice] = useState<Decision | 'dismiss' | null>(null);
  const [reason, setReason] = useState('');
  const [tell, setTell] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => caseDetail(id).then(setC).catch((e: Error) => setError(e.message)), [id]);
  useEffect(() => { void load(); }, [load]);

  async function run(job: () => Promise<unknown>) {
    setBusy(true); setError(null);
    try { await job(); await load(); } catch (e) { setError((e as Error).message); }
    setBusy(false);
  }
  async function submit() {
    if (!choice) return;
    if (choice === 'ban' && !window.confirm('Ban this account and its phone number for good?')) return;
    await run(() => (choice === 'dismiss' ? dismiss(id, reason) : decide(id, choice, reason, tell)));
  }

  if (!c) return error ? <div className="error" role="alert">{error}</div> : <p className="muted">Loading…</p>;
  const closed = c.state === 'actioned' || c.state === 'dismissed';
  const first = c.reports[0];
  const left = timeLeft(c.sla_due_at, now);
  const photoCount = Math.max(0, ...c.reports.map((r) => r.photo_count));
  return (
    <>
      <p><Link href="/moderation" className="muted">← Back to queue</Link></p>
      <div className="head">
        <div>
          <h1>Case <span className="mono">{c.case_id.slice(0, 8).toUpperCase()}</span> <span className={`p p${c.priority}`}>P{c.priority}</span></h1>
          <p className="muted">{first ? REASONS[first.reason] : ''} · {closed ? `closed ${c.closed_at ? clock(c.closed_at) : ''} (${c.state})`
            : now ? <>target <span className={left.late ? 'late' : ''}>{left.text}</span></> : null}</p>
        </div>
        {!closed && !c.mine ? <button className="btn" disabled={busy} onClick={() => void run(() => takeCase(id))}>Take this case</button>
          : !closed ? <span className="pill on">Yours</span> : null}
      </div>
      {error ? <div className="error" role="alert">{error}</div> : null}

      <div className="grid two">
        <div className="grid">
          <div className="card">
            <h2>Account <span className="mono">{c.ref}</span></h2>
            {c.account ? (
              <p style={{ margin: 0 }}>
                {c.account.profiles?.map((p) => [p.gender, p.intent].filter(Boolean).join(', ')).join(' · ')}, {c.account.age} ·{' '}
                {c.account.verified ? 'selfie verified' : 'not selfie verified'} · joined {new Date(c.account.joined).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })} ·{' '}
                {c.account.trips} trip{c.account.trips === 1 ? '' : 's'} · {c.account.prior_actions} prior action{c.account.prior_actions === 1 ? '' : 's'} · state <b>{c.account.state}</b>
                {c.account.on_hold ? <span className="pill dash" style={{ marginLeft: 8 }}>hidden pending review</span> : null}
              </p>
            ) : <p className="muted" style={{ margin: 0 }}>The account has been deleted. The evidence is kept for the retention period.</p>}
            <p className="muted" style={{ marginBottom: 0 }}>The reporter stays anonymous. You see only the evidence they attached.</p>
          </div>

          {c.reports.map((r, i) => (
            <div className="card" key={i}>
              <h2>Report {c.reports.length > 1 ? i + 1 : ''} · {REASONS[r.reason]} <span className="muted mono" style={{ fontWeight: 400 }}>{clock(r.at)}</span></h2>
              {r.details ? <p style={{ whiteSpace: 'pre-wrap' }}>“{r.details}”</p> : null}
              {r.profile ? <p className="muted">Profile at report time (version {r.profile.version}): {[r.profile.first_name, r.profile.headline ?? r.profile.role_title].filter(Boolean).join(' · ')}
                {r.profile.prompts?.length ? <> · prompts: {r.profile.prompts.map((p) => `“${p.a}”`).join(', ')}</> : null}</p> : null}
              {r.messages.length ? <>
                <p className="muted" style={{ marginBottom: 4 }}>Messages copied at report time · can’t be edited</p>
                {r.messages.map((m) => <div key={m.seq} className={`bubble ${m.from}`}>{m.body ?? `[${m.kind}]`}<div className="muted mono" style={{ fontSize: 11 }}>{m.from} · {clock(m.at)}</div></div>)}
              </> : <p className="muted">No chat attached.</p>}
              {r.again.map((a, j) => <p key={j} className="muted">Reported again · {REASONS[a.reason]} · {clock(a.at)} · {a.messages.length} messages</p>)}
            </div>
          ))}

          {photoCount ? (
            <div className="card">
              <h2>Profile photos at report time</h2>
              {/* eslint-disable-next-line @next/next/no-img-element -- 5-minute signed links; nothing to optimise */}
              {photos ? <div className="photos">{photos.map((u) => <div className="ph" key={u}><img src={u} alt="Reported profile photo" /></div>)}</div>
                : <><div className="photos">{Array.from({ length: photoCount }, (_, k) => <div className="ph" key={k}>Hidden</div>)}</div>
                  <p><button className="btn ghost sm" onClick={() => void casePhotos(id).then((u) => { setPhotos(u); void load(); }).catch((e: Error) => setError(e.message))}>Show photos</button>
                    <span className="muted"> Opening them is logged.</span></p></>}
            </div>
          ) : null}
        </div>

        <div className="grid">
          {!closed ? (
            <div className="card">
              <h2>Decision</h2>
              <div className="choices" role="radiogroup" aria-label="Decision">
                {CHOICES.map((o) => <button key={o.v} role="radio" aria-checked={choice === o.v} className={`choice ${choice === o.v ? 'on' : ''}`} onClick={() => setChoice(o.v)}>{o.l}<small>{o.s}</small></button>)}
              </div>
              <label htmlFor="reason">Reason (required; the person sees a short version)</label>
              <textarea id="reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} placeholder="What happened, and which rule it broke" />
              {choice && choice !== 'dismiss' && choice !== 'escalate_legal' ? (
                <label className="check"><input type="checkbox" checked={tell} onChange={(e) => setTell(e.target.checked)} /> Tell the reporter an action was taken (no names)</label>
              ) : null}
              <p className="muted" style={{ fontSize: 12 }}>A ban covers the account and its phone number. We keep no face data.</p>
              <button className="btn" disabled={busy || !choice || reason.trim().length < 5} onClick={() => void submit()}>Confirm decision</button>
            </div>
          ) : null}
          <div className="card">
            <h2>Audit trail</h2>
            <ul className="trail">{(c.trail ?? []).map((t, i) => <li key={i}><span className="mono muted">{clock(t.at)}</span><span>{t.what}</span></li>)}</ul>
          </div>
        </div>
      </div>
    </>
  );
}
