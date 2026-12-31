'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';

import { account, isTester, lookup, setTester, useAction, when, type AccountView, type Found } from '@/lib/staff';

// Support lookup (HOP-144): by full phone number or short account id, never by name. No chats here.
export default function Support() {
  const [q, setQ] = useState('');
  const [found, setFound] = useState<Found[] | null>(null);
  const [a, setA] = useState<AccountView | null>(null);
  const { busy, error, run } = useAction();

  const search = () => run(async () => { setA(null); const r = await lookup(q); setFound(r); if (r.length === 1) setA(await account(r[0]!.account_id)); });
  return (
    <>
      <div className="head"><div><h1>Support</h1><p className="muted">Find an account by its full phone number or its short id. Every search is logged.</p></div></div>
      <form className="card" style={{ display: 'flex', gap: 10, alignItems: 'center' }} onSubmit={(e) => { e.preventDefault(); void search(); }}>
        <input aria-label="Phone number or short id" placeholder="+91 90000 00001 or #8B7C" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="btn" disabled={busy || !q.trim()}>Find</button>
      </form>
      {error ? <div className="error" role="alert">{error}</div> : null}
      {found && found.length === 0 ? <p className="muted">No account matches.</p> : null}
      {found && found.length > 1 ? (
        <div className="card" style={{ marginTop: 14, padding: 0 }}><table><tbody>
          {found.map((f) => <tr key={f.account_id} tabIndex={0} onClick={() => void run(async () => setA(await account(f.account_id)))}>
            <td className="mono">{f.ref}</td><td>{f.first_name}</td><td className="mono">{f.phone}</td><td>{f.state}</td></tr>)}
        </tbody></table></div>
      ) : null}
      {a ? (
        <div className="grid two" style={{ marginTop: 14 }}>
          <div className="grid">
            <div className="card">
              <h2>{a.first_name} <span className="mono muted">{a.ref}</span></h2>
              <p style={{ margin: 0 }}>
                <span className="mono">{a.phone}</span> · {a.age} · state <b>{a.state}</b>{a.on_hold ? <span className="pill dash" style={{ marginLeft: 8 }}>hidden pending review</span> : null}
                {' '}· {a.verified ? 'selfie verified' : 'not selfie verified'} · joined {when(a.joined)}
                {a.deletion_requested_at ? <> · closing since {when(a.deletion_requested_at)}</> : null}
              </p>
              <p className="muted" style={{ marginBottom: 0 }}>House rules {a.house_rules_version ? `v${a.house_rules_version} accepted` : 'not accepted yet'} · {a.matches} matches ·
                {' '}{a.reports_made} reports made · {a.reports_about} reports about them</p>
            </div>
            <Tester id={a.account_id} />
            <div className="card">
              <h2>Profiles</h2>
              {a.profiles.length ? a.profiles.map((p) => <p key={p.intent} style={{ margin: '4px 0' }}>{p.intent} · {p.visible ? 'shown' : 'hidden'} · {p.photos} photos · {p.completeness}% complete</p>)
                : <p className="muted">No profiles yet.</p>}
            </div>
            <div className="card">
              <h2>Recent trips</h2>
              {a.trips.length ? <ul className="trail">{a.trips.map((t, i) => <li key={i}><span className="mono muted">{when(t.at)}</span><span>{t.airport} {t.terminal} · {t.state}</span></li>)}</ul>
                : <p className="muted">No trips yet.</p>}
            </div>
          </div>
          <div className="grid">
            <div className="card">
              <h2>Safety history</h2>
              {a.open_cases.length ? <p>Open cases: {a.open_cases.map((c) => <Link key={c} href={`/cases/${c}`} className="mono" style={{ marginRight: 8 }}>{c.slice(0, 8).toUpperCase()}</Link>)}</p> : null}
              {a.actions.length ? <ul className="trail">{a.actions.map((x, i) => <li key={i}><span className="mono muted">{when(x.at)}</span><span>{x.kind.replaceAll('_', ' ')}{x.until ? ` until ${when(x.until)}` : ''} · {x.reason}</span></li>)}</ul>
                : <p className="muted">No actions on this account.</p>}
            </div>
            <div className="card">
              <h2>Data requests</h2>
              {a.requests.length ? <ul className="trail">{a.requests.map((r, i) => <li key={i}><span className="mono muted">{when(r.at)}</span><span>{r.kind} · {r.state}</span></li>)}</ul>
                : <p className="muted">None.</p>}
            </div>
            <p className="muted">Chats and exact places are never shown here. Safety evidence is only on a case.</p>
          </div>
        </div>
      ) : null}
    </>
  );
}

// Pilot testers can check in at an airport that isn't live yet (DEL T3 during the field test).
function Tester({ id }: { id: string }) {
  const [on, setOn] = useState<boolean | null>(null);
  const { busy, error, run } = useAction();
  useEffect(() => { void isTester(id).then(setOn); }, [id]);
  return (
    <div className="card">
      <h2>Pilot tester</h2>
      <p className="muted" style={{ marginTop: 0 }}>Can check in at airports that aren’t open to everyone yet, for field tests.</p>
      <label className="check"><input type="checkbox" checked={!!on} disabled={busy || on === null}
        onChange={(e) => void run(async () => { await setTester(id, e.target.checked); setOn(e.target.checked); })} />Pilot tester</label>
      {error ? <div className="error" role="alert">{error}</div> : null}
    </div>
  );
}
