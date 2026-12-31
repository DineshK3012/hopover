'use client';
import { useCallback, useEffect, useState } from 'react';

import {
  DAYS, hoursText, inr, NEEDS_NOTE, offer as loadOffer, offerAction, offers as loadOffers, OFFER_STATES, OFFER_STEPS, partners as loadPartners, saveOffer,
  SCOPES, STEP_LABEL, useAction, valueText, when, type Offer, type OfferAction, type OfferDetail, type OfferScope, type Partner, type PartnerVenue, type ValueType,
} from '@/lib/staff';

type Tab = 'waiting' | 'live' | 'drafts' | 'ended';
const TABS: { v: Tab; label: string }[] = [{ v: 'waiting', label: 'Waiting' }, { v: 'live', label: 'Live' }, { v: 'drafts', label: 'Drafts' }, { v: 'ended', label: 'Ended' }];

// Offer review (HOP-143, kit board "Admin-offer-review"): offers waiting first, what travellers would
// see, the checks, and the decision with a note for the partner. Also where offers are written.
export default function Offers() {
  const [tab, setTab] = useState<Tab>('waiting');
  const [rows, setRows] = useState<Offer[] | null>(null);
  const [sel, setSel] = useState<OfferDetail | null>(null);
  const [editing, setEditing] = useState<Offer | 'new' | null>(null);
  const [note, setNote] = useState('');
  const { busy, error, setError, run } = useAction();

  const load = useCallback(() => loadOffers(tab).then(setRows).catch((e: Error) => setError(e.message)), [tab, setError]);
  useEffect(() => { void load(); }, [load]);
  const open = (id: string) => run(async () => { setSel(await loadOffer(id)); setEditing(null); setNote(''); });
  const act = (a: OfferAction) => run(async () => {
    await offerAction(sel!.id, a, note); setNote('');
    const [, fresh] = await Promise.all([load(), loadOffer(sel!.id)]);
    setSel(fresh);
  });

  return (
    <>
      <div className="head">
        <div><h1>Offer review</h1><p className="muted">Review within 1 working day. Offers stay neutral, so places never signal who is dating.</p></div>
        <button className="btn" onClick={() => { setEditing('new'); setSel(null); }}>New offer</button>
      </div>
      <div className="tabs" role="tablist" aria-label="Offers">
        {TABS.map((t) => <button key={t.v} role="tab" aria-selected={tab === t.v} className={`tab ${tab === t.v ? 'on' : ''}`}
          onClick={() => { setTab(t.v); setSel(null); }}>{t.label}{tab === t.v && rows ? ` · ${rows.length}` : ''}</button>)}
      </div>
      {error ? <div className="error" role="alert">{error}</div> : null}
      <div className="grid two" style={{ marginTop: 14 }}>
        <div className="card" style={{ padding: 0 }}>
          <table>
            <thead><tr><th>Offer</th><th>Partner</th><th>State</th><th>Changed</th></tr></thead>
            <tbody>{(rows ?? []).map((o) => (
              <tr key={o.id} tabIndex={0} className={sel?.id === o.id ? 'sel' : ''} onClick={() => void open(o.id)} onKeyDown={(e) => { if (e.key === 'Enter') void open(o.id); }}>
                <td><b>{o.title}</b><div className="muted" style={{ fontSize: 12 }}>{SCOPES[o.scope]} · {o.venues.join(', ')}</div></td>
                <td>{o.partner}</td><td><State s={o.state} /></td><td className="mono muted">{when(o.updated_at)}</td>
              </tr>))}</tbody>
          </table>
          {rows && rows.length === 0 ? <p className="muted" style={{ padding: 16, margin: 0 }}>Nothing here.</p> : null}
        </div>

        {editing ? <Editor offer={editing === 'new' ? null : editing} onDone={async (id) => { setEditing(null); await load(); if (id) await open(id); }} />
          : sel ? (
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
              <h2>{sel.title}</h2><State s={sel.state} />
            </div>
            <ul className="trail">{([
              ['Kind', `${SCOPES[sel.scope]}${sel.featured ? ' · featured' : ''}`],
              ['Partner', `${sel.partner} · ${sel.venues.join(', ')}`],
              ['Value', `${valueText(sel)}${sel.max_discount != null ? ` · up to ${inr(sel.max_discount)}` : ''}${sel.min_spend != null ? ` · min. spend ${inr(sel.min_spend)}` : ''}`],
              ['Runs', `${hoursText(sel.hours)}, ${when(sel.valid_from)} – ${when(sel.valid_to)}`],
              ['Limits', `${sel.per_user_limit} per person${sel.daily_cap ? ` · ${sel.daily_cap} a day` : ''}${sel.total_cap ? ` · ${sel.total_cap} in all` : ''}`],
              ['Fee', sel.funded_by === 'hopover' ? 'Funded by Hopover' : `${inr(sel.fee.inr ?? 0)} per redemption`],
              ['Used', `${sel.issued} out · ${sel.redeemed} redeemed · v${sel.version}`],
            ] as const).map(([k, v]) => <li key={k}><span className="muted" style={{ width: 120, flex: 'none' }}>{k}</span><span>{v}</span></li>)}</ul>
            <h2 style={{ marginTop: 14 }}>Terms</h2>
            <p style={{ marginTop: 0, whiteSpace: 'pre-wrap' }}>{sel.terms}</p>
            <h2>How travellers would see it</h2>
            <div className="card" style={{ background: 'transparent' }}><b>{sel.venues[0] ?? '—'}</b><div style={{ fontSize: 18, fontWeight: 600, marginTop: 4 }}>{sel.title}</div>
              <div className="muted" style={{ fontSize: 12 }}>{sel.scope === 'traveller' ? 'Get offer' : 'With a confirmed meetup here'}</div></div>
            <h2 style={{ marginTop: 14 }}>Checks</h2>
            <ul className="trail">{sel.checks.map((c, i) => (
              <li key={i}><span className={`p ${c.ok ? 'p2' : 'p0'}`} aria-label={c.ok ? 'Fine' : 'Needs a look'}>{c.ok ? '✓' : '!'}</span><span>{c.text}</span></li>))}</ul>
            {sel.review_note ? <p className="muted">Last note: {sel.review_note}</p> : null}

            <h2 style={{ marginTop: 14 }}>Decision</h2>
            {OFFER_STEPS[sel.state].some((x) => NEEDS_NOTE.includes(x) || x === 'submit') ? (
              <><label htmlFor="note">Note to the partner</label>
                <textarea id="note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} /></>
            ) : null}
            <p style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {OFFER_STEPS[sel.state].map((x) => (
                <button key={x} className={`btn ${x === 'approve' || x === 'submit' || x === 'resume' ? '' : 'ghost'}`}
                  disabled={busy || (NEEDS_NOTE.includes(x) && !note.trim())} onClick={() => void act(x)}>{STEP_LABEL[x]}</button>
              ))}
              {sel.state !== 'live' && sel.state !== 'ended' ? <button className="btn ghost" disabled={busy} onClick={() => setEditing(sel)}>Edit</button> : null}
            </p>
            <h2 style={{ marginTop: 14 }}>{sel.partner} so far</h2>
            <p className="muted mono" style={{ margin: 0 }}>Offers approved {sel.partner_stats.approved} of {sel.partner_stats.offers} · redemptions, 30 days {sel.partner_stats.redemptions_30d}</p>
          </div>
        ) : <p className="muted">Pick an offer to review it.</p>}
      </div>
    </>
  );
}

function State({ s }: { s: Offer['state'] }) {
  return <span className={`pill ${s === 'live' ? 'on' : s === 'pending_review' ? '' : 'dash'}`}>{OFFER_STATES[s]}</span>;
}

// Dates in the date fields are the browser's own local days ("2027-01-05"), never UTC ones.
const localDay = (d: Date) => d.toLocaleDateString('en-CA');
const day = (iso: string) => localDay(new Date(iso));
const plusDays = (n: number) => localDay(new Date(Date.now() + n * 86_400_000));

// Writing or changing an offer. Saving puts it back in draft; "Send for review" is a separate step.
function Editor({ offer, onDone }: { offer: Offer | null; onDone: (id: string | null) => Promise<void> }) {
  const [ps, setPs] = useState<{ partners: Partner[]; venues: PartnerVenue[] } | null>(null);
  const [f, setF] = useState(() => ({
    partner_id: offer?.partner_id ?? '', scope: (offer?.scope ?? 'meetup_pair') as OfferScope, title: offer?.title ?? '', terms: offer?.terms ?? '',
    value_type: (offer?.value_type ?? 'percent') as ValueType, value: offer?.value?.toString() ?? '', max_discount: offer?.max_discount?.toString() ?? '',
    min_spend: offer?.min_spend?.toString() ?? '', dating: offer ? offer.intents.includes('dating') : true, networking: offer ? offer.intents.includes('networking') : true,
    from: offer ? day(offer.valid_from) : plusDays(0), to: offer ? day(offer.valid_to) : plusDays(60),
    timed: !!offer?.hours?.length, days: offer?.hours?.[0]?.dow ?? [1, 2, 3, 4, 5], open: offer?.hours?.[0]?.from ?? '17:00', close: offer?.hours?.[0]?.to ?? '21:00',
    per_user_limit: (offer?.per_user_limit ?? 1).toString(), daily_cap: offer?.daily_cap?.toString() ?? '', total_cap: offer?.total_cap?.toString() ?? '',
    funded_by: offer?.funded_by ?? 'partner', fee_inr: offer?.fee.inr?.toString() ?? '', featured: offer?.featured ?? false, venue_ids: offer?.venue_ids ?? [] as string[],
  }));
  const { busy, error, setError, run } = useAction();
  useEffect(() => { loadPartners().then(setPs).catch((e: Error) => setError(e.message)); }, [setError]);
  const set = (p: Partial<typeof f>) => setF({ ...f, ...p });
  const partner = ps?.partners.find((p) => p.id === f.partner_id);
  const input = (k: 'title' | 'value' | 'max_discount' | 'min_spend' | 'per_user_limit' | 'daily_cap' | 'total_cap' | 'fee_inr', label: string, type = 'number') => (
    <><label htmlFor={k}>{label}</label><input id={k} type={type} value={f[k]} onChange={(e) => set({ [k]: e.target.value })} /></>
  );

  const save = () => run(async () => {
    const id = await saveOffer({
      id: offer?.id, partner_id: f.partner_id, scope: f.scope, title: f.title, terms: f.terms, value_type: f.value_type, value: f.value,
      max_discount: f.max_discount, min_spend: f.min_spend, intents: [...(f.dating ? ['dating'] : []), ...(f.networking ? ['networking'] : [])],
      valid_from: new Date(`${f.from}T00:00`).toISOString(), valid_to: new Date(`${f.to}T23:59`).toISOString(),
      hours: f.timed ? [{ dow: f.days, from: f.open, to: f.close }] : null,
      per_user_limit: f.per_user_limit, daily_cap: f.daily_cap, total_cap: f.total_cap, funded_by: f.funded_by, fee_inr: f.fee_inr,
      featured: f.featured, venue_ids: f.venue_ids,
    });
    await onDone(id);
  });

  return (
    <form className="card" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <h2>{offer ? 'Change offer' : 'New offer'}</h2>
      <label htmlFor="partner">Partner</label>
      <select id="partner" className="input" value={f.partner_id} onChange={(e) => set({ partner_id: e.target.value, venue_ids: [] })}>
        <option value="">Pick a partner</option>
        {ps?.partners.map((p) => <option key={p.id} value={p.id}>{p.brand_name}</option>)}
      </select>
      <label htmlFor="scope">Who it’s for</label>
      <select id="scope" className="input" value={f.scope} onChange={(e) => set({ scope: e.target.value as OfferScope })}>
        <option value="meetup_pair">Meetup perk: two people with a confirmed meetup there</option>
        <option value="traveller">Traveller offer: anyone checked in, on “Get offer”</option>
        <option value="hopover_perk">Hopover perk: a meetup perk Hopover pays for</option>
      </select>
      {input('title', 'Title travellers see (no dating language)', 'text')}
      <label htmlFor="terms">Terms</label>
      <textarea id="terms" value={f.terms} onChange={(e) => set({ terms: e.target.value })} maxLength={400} placeholder="Dine-in only. One per meetup." />
      <label htmlFor="vt">Value</label>
      <select id="vt" className="input" value={f.value_type} onChange={(e) => set({ value_type: e.target.value as ValueType })}>
        <option value="percent">Percent off the bill</option><option value="flat">Amount off (₹)</option>
        <option value="fixed_price">Fixed price (₹)</option><option value="freebie">Something free</option>
      </select>
      {f.value_type !== 'freebie' ? input('value', f.value_type === 'percent' ? 'Percent' : '₹') : null}
      {f.value_type === 'percent' ? input('max_discount', 'Most off (₹, optional)') : null}
      {input('min_spend', 'Minimum spend (₹, optional)')}
      <label>Modes</label>
      <label className="check" style={{ margin: '4px 0' }}><input type="checkbox" checked={f.dating} onChange={(e) => set({ dating: e.target.checked })} />Dating</label>
      <label className="check" style={{ margin: '4px 0' }}><input type="checkbox" checked={f.networking} onChange={(e) => set({ networking: e.target.checked })} />Networking</label>
      <div className="grid" style={{ gridTemplateColumns: '1fr 1fr' }}>
        <div><label htmlFor="from">From</label><input id="from" type="date" value={f.from} onChange={(e) => set({ from: e.target.value })} /></div>
        <div><label htmlFor="to">Until</label><input id="to" type="date" value={f.to} onChange={(e) => set({ to: e.target.value })} /></div>
      </div>
      <label className="check"><input type="checkbox" checked={f.timed} onChange={(e) => set({ timed: e.target.checked })} />Only on some days or hours</label>
      {f.timed ? (
        <>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
            {DAYS.map((d, i) => <button key={d} type="button" className={`tab ${f.days.includes(i) ? 'on' : ''}`} aria-pressed={f.days.includes(i)}
              onClick={() => set({ days: f.days.includes(i) ? f.days.filter((x) => x !== i) : [...f.days, i].sort() })}>{d}</button>)}
          </div>
          <div className="grid" style={{ gridTemplateColumns: '1fr 1fr' }}>
            <div><label htmlFor="open">From</label><input id="open" type="time" value={f.open} onChange={(e) => set({ open: e.target.value })} /></div>
            <div><label htmlFor="close">To</label><input id="close" type="time" value={f.close} onChange={(e) => set({ close: e.target.value })} /></div>
          </div>
        </>
      ) : null}
      <div className="grid" style={{ gridTemplateColumns: '1fr 1fr 1fr' }}>
        <div>{input('per_user_limit', 'Per person')}</div><div>{input('daily_cap', 'A day (optional)')}</div><div>{input('total_cap', 'In all (optional)')}</div>
      </div>
      <label htmlFor="funded">Paid for by</label>
      <select id="funded" className="input" value={f.funded_by} onChange={(e) => set({ funded_by: e.target.value as 'partner' | 'hopover' })}>
        <option value="partner">The partner</option><option value="hopover">Hopover (no fee)</option>
      </select>
      {f.funded_by === 'partner' ? input('fee_inr', `Fee per redemption (₹)${partner?.per_redemption_inr ? `, rate card ₹${partner.per_redemption_inr}` : ''}`) : null}
      <label className="check"><input type="checkbox" checked={f.featured} onChange={(e) => set({ featured: e.target.checked })} />Featured (one per zone, labelled)</label>
      <label>Places</label>
      {partner ? partner.venue_ids.map((id) => {
        const v = ps?.venues.find((x) => x.id === id);
        return (
          <label key={id} className="check" style={{ margin: '4px 0' }}>
            <input type="checkbox" checked={f.venue_ids.includes(id)}
              onChange={(e) => set({ venue_ids: e.target.checked ? [...f.venue_ids, id] : f.venue_ids.filter((x) => x !== id) })} />
            {v?.name ?? id} <span className="muted">{v?.where}</span>
          </label>
        );
      }) : <p className="muted">Pick a partner to see their places.</p>}
      {error ? <div className="error" role="alert">{error}</div> : null}
      <p style={{ display: 'flex', gap: 8 }}>
        <button className="btn" disabled={busy || !f.partner_id}>Save as draft</button>
        <button type="button" className="btn ghost" onClick={() => void onDone(null)}>Cancel</button>
      </p>
    </form>
  );
}
