'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { useNow } from '@/components/useNow';
import { ago, cases, REASONS, timeLeft, type CaseRow } from '@/lib/staff';

const TABS = [{ v: 'open', l: 'Open' }, { v: 'mine', l: 'Mine' }, { v: 'escalated', l: 'Escalated' }, { v: 'closed', l: 'Closed' }] as const;

// Kit board "Admin-moderation": sorted by priority, then time left.
export default function Moderation() {
  const router = useRouter();
  const now = useNow();
  const [tab, setTab] = useState<(typeof TABS)[number]['v']>('open');
  const [search, setSearch] = useState('');
  const [rows, setRows] = useState<CaseRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  // the list refreshes every minute; "time left" redraws from the clock in between
  useEffect(() => {
    const load = () => cases(tab, search).then((r) => { setRows(r); setError(null); }).catch((e: Error) => setError(e.message));
    const t = setTimeout(load, search ? 250 : 0);
    const id = setInterval(load, 60_000);
    return () => { clearTimeout(t); clearInterval(id); };
  }, [tab, search]);

  const open = (id: string) => router.push(`/cases/${id}`);
  return (
    <>
      <div className="head">
        <div><h1>Moderation</h1><p className="muted">Under 18, threats and photos of the reporter are always P0 (1 h target, day and night).</p></div>
        <div style={{ width: 260 }}><input aria-label="Case or account id" placeholder="Case or account id" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
      </div>
      <div className="tabs" role="tablist" aria-label="Queue">
        {TABS.map((t) => <button key={t.v} role="tab" aria-selected={tab === t.v} className={`tab ${tab === t.v ? 'on' : ''}`} onClick={() => setTab(t.v)}>{t.l}</button>)}
      </div>
      {error ? <div className="error" role="alert">{error}</div> : null}
      <div className="card" style={{ marginTop: 14, padding: 0 }}>
        <table>
          <thead><tr><th>Priority</th><th>Reason</th><th>Account</th><th>Reports · 30 d</th><th>{tab === 'closed' ? 'State' : 'Time left'}</th><th>Owner</th><th>Age</th></tr></thead>
          <tbody>
            {(rows ?? []).map((r) => {
              const left = timeLeft(r.sla_due_at, now);
              return (
                <tr key={r.case_id} tabIndex={0} onClick={() => open(r.case_id)} onKeyDown={(e) => { if (e.key === 'Enter') open(r.case_id); }}>
                  <td><span className={`p p${r.priority}`}>P{r.priority}</span></td>
                  <td>{REASONS[r.reason]}{r.on_hold ? <span className="pill dash" style={{ marginLeft: 8 }}>hidden</span> : null}</td>
                  <td className="mono">{r.ref}</td>
                  <td className="mono">{r.reports}</td>
                  <td className="mono">{tab === 'closed' ? r.state : now ? <span className={left.late ? 'late' : ''}>{left.text}</span> : null}</td>
                  <td>{r.owner ?? <span className="muted">—</span>}</td>
                  <td className="muted">{now ? ago(r.created_at, now) : null}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {rows && rows.length === 0 ? <p className="muted" style={{ padding: 16, margin: 0 }}>{tab === 'open' ? 'No open cases. The queue is clear.' : 'Nothing here.'}</p> : null}
      </div>
    </>
  );
}
