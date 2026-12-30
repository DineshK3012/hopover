'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';

import {
  CATEGORIES, closeVenue, DAYS, places, saveHours, saveVenue, saveZoneLabel, useAction, when, type Airport, type Hours, type Venue, type Zone,
} from '@/lib/staff';

const EMPTY = { name: '', category: 'cafe', landmark: '', walk: 2, min_age: 0, public: true, meetups: true, active: true };

// Kit board "Admin-venues" (HOP-142): airports → terminals → zones → venues, with hours and closures.
export default function Places() {
  const [data, setData] = useState<Airport[] | null>(null);
  const [zoneId, setZoneId] = useState<string | null>(null);
  const [venueId, setVenueId] = useState<string | 'new' | null>(null);
  const { busy, error, setError, run } = useAction();
  const [saved, setSaved] = useState<string | null>(null);
  const act = (what: string, job: () => Promise<unknown>) => void run(job).then((ok) => setSaved(ok ? what : null));

  // every zone with its airport's time zone; the open zone and venue are read from here, so they're never stale
  const zones = useMemo(() => (data ?? []).flatMap((a) => a.terminals.flatMap((t) => t.zones.map((z) => ({ ...z, tz: a.tz })))), [data]);
  const zone = zones.find((z) => z.id === zoneId) ?? null;
  const venue = venueId === 'new' ? 'new' : zone?.venues.find((v) => v.id === venueId) ?? null;

  const load = useCallback(() => places().then(setData).catch((e: Error) => setError(e.message)), [setError]);
  useEffect(() => { void load(); }, [load]);

  return (
    <>
      <div className="head"><div><h1>Airports and venues</h1><p className="muted">What check-in and meetup suggestions use. Every change is logged.</p></div></div>
      {error ? <div className="error" role="alert">{error}</div> : null}
      {saved && !error ? <p role="status" className="pill on" style={{ marginBottom: 12 }}>{saved}</p> : null}
      <div className="grid" style={{ gridTemplateColumns: '300px 1fr', alignItems: 'start' }}>
        <div className="card">
          {(data ?? []).map((a) => (
            <div key={a.id} style={{ marginBottom: 12 }}>
              <h2>{a.iata} · {a.name}{a.is_test ? <span className="pill dash" style={{ marginLeft: 8 }}>test</span> : null}</h2>
              {a.terminals.map((t) => (
                <div key={t.id} style={{ marginBottom: 8 }}>
                  <div className="muted" style={{ fontSize: 12, margin: '6px 0' }}>{t.code} · {t.name}</div>
                  {t.zones.map((z) => (
                    <button key={z.id} className={`choice ${zoneId === z.id ? 'on' : ''}`} style={{ width: '100%', marginBottom: 6 }}
                      onClick={() => { setZoneId(z.id); setVenueId(null); setSaved(null); }}>
                      Zone {z.code} · {z.label}<small>{z.side} · {z.pax_area} · {z.venues.length} venue{z.venues.length === 1 ? '' : 's'}</small>
                    </button>
                  ))}
                </div>
              ))}
            </div>
          ))}
          {data && data.length === 0 ? <p className="muted">No airports in your scope.</p> : null}
        </div>
        {zone ? (
          <div className="grid">
            <ZoneLabel key={zone.id + zone.label} zone={zone} busy={busy} onSave={(l) => act('Zone label saved', async () => { await saveZoneLabel(zone.id, l); await load(); })} />
            <div className="card" style={{ padding: 0 }}>
              <table>
                <thead><tr><th>Venue</th><th>Kind</th><th>Walk</th><th>Age</th><th>State</th><th /></tr></thead>
                <tbody>{zone.venues.map((v) => (
                  <tr key={v.id} tabIndex={0} className={venueId === v.id ? 'sel' : ''} onClick={() => setVenueId(v.id)}>
                    <td>{v.name}<div className="muted" style={{ fontSize: 12 }}>{v.landmark}</div></td><td>{v.category}</td><td className="mono">{v.walk} min</td>
                    <td className="mono">{v.min_age || '—'}</td>
                    <td>{!v.active ? <span className="pill dash">inactive</span> : !v.meetups ? <span className="pill">no meetups</span> : <span className="pill on">live</span>}</td>
                    <td className="muted">{v.hours.length} hours{v.closures.length ? ' · closure' : ''}</td>
                  </tr>))}</tbody>
              </table>
              <p style={{ padding: '0 12px' }}><button className="btn ghost sm" onClick={() => setVenueId('new')}>Add a venue</button></p>
            </div>
            {venue ? <VenueEditor key={venue === 'new' ? 'new' : venue.id} zone={zone} venue={venue} busy={busy} tz={zone.tz}
              // a venue just added becomes the open one, so the next save updates it instead of adding another
              onSave={(v, h) => act('Venue saved', async () => { const id = await saveVenue({ ...v, zone_id: zone.id }); if (h) await saveHours(id, h); await load(); setVenueId(id); })}
              onClose={(from, to, reason) => act('Closure added', async () => { if (venue !== 'new') await closeVenue(venue.id, from, to, reason); await load(); })} /> : null}
          </div>
        ) : <p className="muted">Pick a zone.</p>}
      </div>
    </>
  );
}

function ZoneLabel({ zone, busy, onSave }: { zone: Zone; busy: boolean; onSave: (label: string) => void }) {
  const [label, setLabel] = useState(zone.label);
  return (
    <form className="card" style={{ display: 'flex', gap: 10, alignItems: 'flex-end' }} onSubmit={(e) => { e.preventDefault(); onSave(label); }}>
      <div style={{ flex: 1 }}><label htmlFor="zl" style={{ marginTop: 0 }}>Zone {zone.code} label, as travellers see it</label>
        <input id="zl" value={label} maxLength={40} onChange={(e) => setLabel(e.target.value)} /></div>
      <button className="btn ghost" disabled={busy || label.trim() === zone.label}>Save label</button>
    </form>
  );
}

function VenueEditor({ venue, busy, onSave, onClose, tz }: {
  zone: Zone; venue: Venue | 'new'; busy: boolean; tz: string;
  onSave: (v: Partial<Venue>, hours: Hours[] | null) => void; onClose: (from: string, to: string, reason: string) => void;
}) {
  const start = venue === 'new' ? EMPTY : venue;
  const [v, setV] = useState({ ...start, landmark: start.landmark ?? '' });
  const [hours, setHours] = useState<Hours[]>(venue === 'new' ? [] : venue.hours);
  const [closure, setClosure] = useState({ from: '', to: '', reason: '' });
  const set = <K extends keyof typeof v>(k: K, val: (typeof v)[K]) => setV((x) => ({ ...x, [k]: val }));
  const everyDay = () => setHours(DAYS.map((_, dow) => ({ dow, opens: '06:00', closes: '23:00' })));

  return (
    <div className="card">
      <h2>{venue === 'new' ? 'New venue' : v.name}</h2>
      <div className="grid" style={{ gridTemplateColumns: '2fr 1fr 1fr 1fr' }}>
        <div><label htmlFor="vn">Name</label><input id="vn" value={v.name} maxLength={60} onChange={(e) => set('name', e.target.value)} /></div>
        <div><label htmlFor="vc">Kind</label><select id="vc" className="input" value={v.category} onChange={(e) => set('category', e.target.value)}>
          {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}</select></div>
        <div><label htmlFor="vw">Walk in zone (min)</label><input id="vw" type="number" min={0} max={30} value={v.walk} onChange={(e) => set('walk', Number(e.target.value))} /></div>
        <div><label htmlFor="va">Minimum age</label><select id="va" className="input" value={v.min_age} onChange={(e) => set('min_age', Number(e.target.value))}>
          {[0, 18, 21, 25].map((a) => <option key={a} value={a}>{a || 'none'}</option>)}</select></div>
      </div>
      <label htmlFor="vl">Landmark (how to find it)</label>
      <input id="vl" value={v.landmark} maxLength={80} placeholder="by gate A2" onChange={(e) => set('landmark', e.target.value)} />
      <div style={{ display: 'flex', gap: 18 }}>
        <label className="check"><input type="checkbox" checked={v.public} onChange={(e) => set('public', e.target.checked)} /> Public place</label>
        <label className="check"><input type="checkbox" checked={v.meetups} onChange={(e) => set('meetups', e.target.checked)} /> Suggest for meetups</label>
        <label className="check"><input type="checkbox" checked={v.active} onChange={(e) => set('active', e.target.checked)} /> Active</label>
      </div>

      <h2 style={{ marginTop: 18 }}>Weekly hours <span className="muted" style={{ fontWeight: 400 }}>· a close before the open runs past midnight</span></h2>
      {hours.map((h, i) => (
        <div key={i} style={{ display: 'grid', gridTemplateColumns: '120px 110px 110px auto', gap: 8, marginBottom: 6 }}>
          <select aria-label="Day" className="input" value={h.dow} onChange={(e) => setHours((x) => x.map((y, j) => (j === i ? { ...y, dow: Number(e.target.value) } : y)))}>
            {DAYS.map((d, n) => <option key={d} value={n}>{d}</option>)}</select>
          <input aria-label="Opens" type="time" value={h.opens} onChange={(e) => setHours((x) => x.map((y, j) => (j === i ? { ...y, opens: e.target.value } : y)))} />
          <input aria-label="Closes" type="time" value={h.closes} onChange={(e) => setHours((x) => x.map((y, j) => (j === i ? { ...y, closes: e.target.value } : y)))} />
          <button className="btn ghost sm" type="button" style={{ justifySelf: 'start' }} onClick={() => setHours((x) => x.filter((_, j) => j !== i))}>Remove</button>
        </div>
      ))}
      <p style={{ display: 'flex', gap: 8 }}>
        <button className="btn ghost sm" type="button" onClick={() => setHours((x) => [...x, { dow: 0, opens: '06:00', closes: '23:00' }])}>Add hours</button>
        <button className="btn ghost sm" type="button" onClick={everyDay}>Every day 06:00–23:00</button>
      </p>
      <button className="btn" disabled={busy || v.name.trim().length < 2} onClick={() => onSave(venue === 'new' ? v : { ...v, id: venue.id }, hours)}>Save venue</button>

      {venue !== 'new' ? (
        <>
          <h2 style={{ marginTop: 20 }}>Closures</h2>
          {venue.closures.map((c, i) => <p key={i} className="muted">{when(c.from, tz)} → {when(c.to, tz)}{c.reason ? ` · ${c.reason}` : ''}</p>)}
          <p className="muted" style={{ fontSize: 12 }}>Times are the airport’s local time ({tz}).</p>
          <div className="grid" style={{ gridTemplateColumns: '1fr 1fr 2fr auto', alignItems: 'end' }}>
            <div><label htmlFor="cf">From (airport time)</label><input id="cf" type="datetime-local" value={closure.from} onChange={(e) => setClosure({ ...closure, from: e.target.value })} /></div>
            <div><label htmlFor="ct">To (airport time)</label><input id="ct" type="datetime-local" value={closure.to} onChange={(e) => setClosure({ ...closure, to: e.target.value })} /></div>
            <div><label htmlFor="cr">Reason</label><input id="cr" value={closure.reason} maxLength={80} onChange={(e) => setClosure({ ...closure, reason: e.target.value })} /></div>
            <button className="btn ghost" disabled={busy || !closure.from || !closure.to}
              onClick={() => onClose(closure.from, closure.to, closure.reason)}>Add closure</button>
          </div>
        </>
      ) : null}
    </div>
  );
}
