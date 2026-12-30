'use client';
import { useCallback, useEffect, useState } from 'react';

import { useNow } from '@/components/useNow';
import {
  acknowledgeGrievance, clock, grievance, grievances, GRIEVANCE_KINDS, resolveGrievance, timeLeft, useAction, type Grievance, type GrievanceRow,
} from '@/lib/staff';

// Complaints (HOP-146): formal grievances with their legal deadlines, most urgent first.
export default function Complaints() {
  const now = useNow();
  const [tab, setTab] = useState<'open' | 'resolved'>('open');
  const [rows, setRows] = useState<GrievanceRow[] | null>(null);
  const [sel, setSel] = useState<Grievance | null>(null);
  const [outcome, setOutcome] = useState('');
  const { busy, error, setError, run } = useAction();

  const load = useCallback(() => grievances(tab).then(setRows).catch((e: Error) => setError(e.message)), [tab, setError]);
  useEffect(() => { void load(); }, [load]);
  const open = (id: string) => run(async () => { setSel(await grievance(id)); setOutcome(''); });
  const refresh = async () => { await load(); if (sel) setSel(await grievance(sel.id)); };

  const due = (r: GrievanceRow) => {
    if (r.resolved_at) return <span className="muted">resolved {clock(r.resolved_at)}</span>;
    const ack = !r.acknowledged_at ? timeLeft(r.acknowledge_by, now) : null;
    const act = timeLeft(r.act_by, now);
    return <span className="mono">{ack ? <><span className={ack.late ? 'late' : ''}>ack {ack.text}</span> · </> : null}<span className={act.late ? 'late' : ''}>act {act.text}</span></span>;
  };

  return (
    <>
      <div className="head"><div><h1>Complaints</h1><p className="muted">Acknowledge within 24 h. Act within 2 h for intimate images or impersonation, 36 h for unlawful content, 7 days otherwise.</p></div></div>
      <div className="tabs" role="tablist" aria-label="Complaints">
        {(['open', 'resolved'] as const).map((t) => <button key={t} role="tab" aria-selected={tab === t} className={`tab ${tab === t ? 'on' : ''}`} onClick={() => { setTab(t); setSel(null); }}>{t === 'open' ? 'Open' : 'Resolved'}</button>)}
      </div>
      {error ? <div className="error" role="alert">{error}</div> : null}
      <div className="grid two" style={{ marginTop: 14 }}>
        <div className="card" style={{ padding: 0 }}>
          <table>
            <thead><tr><th>Kind</th><th>Received</th><th>Deadlines</th><th>Account</th></tr></thead>
            <tbody>{(rows ?? []).map((r) => (
              <tr key={r.id} tabIndex={0} className={sel?.id === r.id ? 'sel' : ''} onClick={() => void open(r.id)} onKeyDown={(e) => { if (e.key === 'Enter') void open(r.id); }}>
                <td>{GRIEVANCE_KINDS[r.kind]}<div className="muted" style={{ fontSize: 12 }}>{r.preview}</div></td>
                <td className="mono muted">{clock(r.received_at)}</td><td>{now ? due(r) : null}</td><td className="mono">{r.account_ref ?? '—'}</td>
              </tr>))}</tbody>
          </table>
          {rows && rows.length === 0 ? <p className="muted" style={{ padding: 16, margin: 0 }}>{tab === 'open' ? 'No open complaints.' : 'Nothing resolved yet.'}</p> : null}
        </div>
        {sel ? (
          <div className="card">
            <h2>{GRIEVANCE_KINDS[sel.kind]}</h2>
            <p style={{ whiteSpace: 'pre-wrap' }}>{sel.details}</p>
            <p className="muted">Reply to: <span className="mono">{sel.contact}</span>{sel.account_ref ? <> · account <span className="mono">{sel.account_ref}</span></> : null}</p>
            {!sel.acknowledged_at && !sel.resolved_at ? <button className="btn ghost" disabled={busy} onClick={() => void run(async () => { await acknowledgeGrievance(sel.id); await refresh(); })}>Acknowledge</button> : null}
            {!sel.resolved_at ? (
              <>
                <label htmlFor="outcome">Outcome (what you did, and what you told the person)</label>
                <textarea id="outcome" value={outcome} onChange={(e) => setOutcome(e.target.value)} maxLength={2000} />
                <p><button className="btn" disabled={busy || outcome.trim().length < 10} onClick={() => void run(async () => { await resolveGrievance(sel.id, outcome); await refresh(); })}>Resolve</button></p>
              </>
            ) : <p><b>Outcome:</b> {sel.outcome}</p>}
            <h2 style={{ marginTop: 16 }}>Trail</h2>
            <ul className="trail"><li><span className="mono muted">{clock(sel.received_at)}</span><span>Received</span></li>
              {sel.trail.map((t, i) => <li key={i}><span className="mono muted">{clock(t.at)}</span><span>{t.what}</span></li>)}</ul>
          </div>
        ) : <p className="muted">Pick a complaint to read it.</p>}
      </div>
    </>
  );
}
