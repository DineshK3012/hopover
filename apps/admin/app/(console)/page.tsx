'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';

import { clock, overview, type Overview } from '@/lib/staff';

// Kit board "Admin-overview": counts only, nobody is located.
export default function OverviewPage() {
  const [o, setO] = useState<Overview | null>(null);
  const [error, setError] = useState<string | null>(null);
  // counts refresh every minute
  useEffect(() => {
    const load = () => overview().then(setO).catch((e: Error) => setError(e.message));
    void load();
    const id = setInterval(load, 60_000);
    return () => clearInterval(id);
  }, []);

  if (error) return <div className="error" role="alert">{error}</div>;
  if (!o) return <p className="muted">Loading…</p>;
  const answered = o.checkins.great + o.checkins.fine + o.checkins.unsafe;
  return (
    <>
      <div className="head"><div><h1>Overview</h1><p className="muted">Counts only. No one is located.</p></div></div>
      <div className="grid stats">
        <div className="card stat"><span className="muted">Live travellers</span><b>{o.live}</b><span className="muted">Dating {o.live_dating} · Networking {o.live_networking}</span></div>
        <div className="card stat"><span className="muted">Matches today</span><b>{o.matches_today}</b></div>
        <div className="card stat"><span className="muted">Meetups today</span><b>{o.meetups_today}</b></div>
        <div className="card stat"><span className="muted">Open safety cases</span><b>{o.open_cases}</b>
          <span className="muted">{o.urgent} urgent · {o.past_target ? <span className="late">{o.past_target} past target</span> : '0 past target'}</span></div>
      </div>
      <div className="grid two" style={{ marginTop: 14 }}>
        <div className="card">
          <h2>By zone, right now</h2>
          {o.zones.length ? (
            <table><thead><tr><th>Airport</th><th>Zone</th><th>Area</th><th>Dating</th><th>Networking</th></tr></thead>
              <tbody>{o.zones.map((z) => <tr key={z.airport + z.zone} style={{ cursor: 'default' }}><td className="mono">{z.airport}</td><td>Zone {z.zone}</td><td className="muted">{z.label}</td><td className="mono">{z.dating}</td><td className="mono">{z.networking}</td></tr>)}</tbody></table>
          ) : <p className="muted">No one is checked in right now.</p>}
        </div>
        <div className="grid">
          <div className="card">
            <h2>Meetup check-ins today</h2>
            <p className="muted">{answered} answered</p>
            {(['great', 'fine', 'unsafe'] as const).map((k) => (
              <div key={k} style={{ display: 'grid', gridTemplateColumns: '90px 1fr 30px', gap: 10, alignItems: 'center', margin: '6px 0' }}>
                <span>{k === 'unsafe' ? 'Felt unsafe' : k[0]!.toUpperCase() + k.slice(1)}</span>
                <div className="bar"><i style={{ width: `${answered ? (o.checkins[k] / answered) * 100 : 0}%` }} /></div>
                <span className="mono">{o.checkins[k]}</span>
              </div>
            ))}
            <p className="muted" style={{ marginBottom: 0 }}>“Felt unsafe” opens an urgent case automatically.</p>
          </div>
          <div className="card">
            <div className="head" style={{ marginBottom: 8 }}><h2 style={{ margin: 0 }}>Recent staff actions</h2><Link href="/moderation" className="muted">Moderation</Link></div>
            {o.recent.length ? <ul className="trail">{o.recent.map((r, i) => <li key={i}><span className="mono muted">{clock(r.at)}</span><span>{r.who} · {r.action.replaceAll('_', ' ')}</span></li>)}</ul>
              : <p className="muted">Nothing yet today.</p>}
          </div>
        </div>
      </div>
    </>
  );
}
