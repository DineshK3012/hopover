'use client';
import { useCallback, useEffect, useState } from 'react';

import {
  invitePartnerUser, partners as loadPartners, removePartnerUser, savePartner, setPartnerVenue, useAction, type Partner, type PartnerVenue,
} from '@/lib/staff';

const KINDS: Record<string, string> = { venue: 'Venue', concessionaire: 'Concessionaire', travel: 'Travel', airport_operator: 'Airport operator' };
const EMPTY_INVITE = { email: '', role: 'cashier', venues: [] as string[] };
const EMPTY = { brand_name: '', legal_name: '', kind: 'venue', billing_email: '', contract_ref: '', per_redemption_inr: '' };
type Form = typeof EMPTY;

// Partners (HOP-143): who they are, which places are theirs, and who works their counters.
export default function Partners() {
  const [data, setData] = useState<{ partners: Partner[]; venues: PartnerVenue[] } | null>(null);
  const [selId, setSelId] = useState<string | 'new' | null>(null);
  const [form, setForm] = useState<Form>(EMPTY);
  const [invite, setInvite] = useState(EMPTY_INVITE);
  const { busy, error, setError, run } = useAction();

  const load = useCallback(() => loadPartners().then(setData).catch((e: Error) => setError(e.message)), [setError]);
  useEffect(() => { void load(); }, [load]);

  const sel = data?.partners.find((p) => p.id === selId) ?? null;
  const pick = (p: Partner | null) => {
    setSelId(p ? p.id : 'new'); setError(null);
    setForm(p ? { brand_name: p.brand_name, legal_name: p.legal_name, kind: p.kind, billing_email: p.billing_email,
      contract_ref: p.contract_ref ?? '', per_redemption_inr: p.per_redemption_inr ?? '' } : EMPTY);
    setInvite(EMPTY_INVITE);
  };
  const save = () => run(async () => { const id = await savePartner({ ...form, id: sel?.id }); await load(); setSelId(id); });
  const venueName = (id: string) => data?.venues.find((v) => v.id === id)?.name ?? 'a place';
  const field = (k: keyof Form, label: string, type = 'text') => (
    <><label htmlFor={k}>{label}</label><input id={k} type={type} value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} /></>
  );

  return (
    <>
      <div className="head">
        <div><h1>Partners</h1><p className="muted">Partners pay for offers to be seen, never for access to people or their data.</p></div>
        <button className="btn" onClick={() => pick(null)}>New partner</button>
      </div>
      {error ? <div className="error" role="alert">{error}</div> : null}
      <div className="grid two">
        <div className="card" style={{ padding: 0 }}>
          <table>
            <thead><tr><th>Partner</th><th>Places</th><th>Offers</th><th>Counter staff</th></tr></thead>
            <tbody>{(data?.partners ?? []).map((p) => (
              <tr key={p.id} tabIndex={0} className={selId === p.id ? 'sel' : ''} onClick={() => pick(p)} onKeyDown={(e) => { if (e.key === 'Enter') pick(p); }}>
                <td><b>{p.brand_name}</b><div className="muted" style={{ fontSize: 12 }}>{KINDS[p.kind] ?? p.kind} · {p.legal_name}</div></td>
                <td className="mono">{p.venue_ids.length}</td>
                <td>{p.offers.live ? <span className="pill on">{p.offers.live} live</span> : null}{' '}
                  {p.offers.waiting ? <span className="pill">{p.offers.waiting} waiting</span> : null}
                  {!p.offers.live && !p.offers.waiting ? <span className="muted">{p.offers.all ? `${p.offers.all} other` : 'None'}</span> : null}</td>
                <td className="mono">{p.users.length}</td>
              </tr>))}</tbody>
          </table>
          {data && data.partners.length === 0 ? <p className="muted" style={{ padding: 16, margin: 0 }}>No partners yet.</p> : null}
        </div>

        {selId ? (
          <div className="card">
            <h2>{sel ? sel.brand_name : 'New partner'}</h2>
            <form onSubmit={(e) => { e.preventDefault(); void save(); }}>
              {field('brand_name', 'Brand travellers see')}
              {field('legal_name', 'Legal name')}
              <label htmlFor="kind">Kind</label>
              <select id="kind" className="input" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
                {Object.entries(KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
              {field('billing_email', 'Billing email', 'email')}
              {field('contract_ref', 'Agreement reference')}
              {field('per_redemption_inr', 'Fee per redemption (₹, from the rate card)', 'number')}
              <p><button className="btn" disabled={busy}>{sel ? 'Save' : 'Add partner'}</button></p>
            </form>

            {sel && data ? (
              <>
                <h2 style={{ marginTop: 18 }}>Places</h2>
                <p className="muted" style={{ marginTop: 0 }}>A place has one partner. Unlinking one takes it out of this partner’s offers.</p>
                {data.venues.map((v) => {
                  const mine = v.partner_id === sel.id; const taken = !!v.partner_id && !mine;
                  return (
                    <label key={v.id} className="check" style={{ margin: '6px 0' }}>
                      <input type="checkbox" checked={mine} disabled={busy || taken}
                        onChange={(e) => void run(async () => { await setPartnerVenue(sel.id, v.id, e.target.checked); await load(); })} />
                      {v.name} <span className="muted">{v.where}{taken ? ' · another partner' : ''}</span>
                    </label>
                  );
                })}

                <h2 style={{ marginTop: 18 }}>Counter staff</h2>
                {sel.users.length ? (
                  <ul className="trail">{sel.users.map((u) => (
                    <li key={u.email} style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                      <span><span className="mono">{u.email}</span> · {u.role}
                        <span className="muted"> · {u.venue_ids?.length ? u.venue_ids.map(venueName).join(', ') : 'all places'}</span>
                        {u.pending ? <> <span className="pill dash">not signed in yet</span></> : null}</span>
                      <button className="btn ghost sm" disabled={busy} onClick={() => void run(async () => { await removePartnerUser(sel.id, u.email); await load(); })}>Remove</button>
                    </li>))}</ul>
                ) : <p className="muted">No one yet.</p>}
                <form onSubmit={(e) => { e.preventDefault(); void run(async () => {
                  await invitePartnerUser(sel.id, invite.email, invite.role, invite.venues); await load(); setInvite(EMPTY_INVITE);
                }); }}>
                  <label htmlFor="inv-email">Add by email. They sign in at the counter page with a code sent there.</label>
                  <input id="inv-email" type="email" value={invite.email} onChange={(e) => setInvite({ ...invite, email: e.target.value })} />
                  <label htmlFor="inv-role">Role</label>
                  <select id="inv-role" className="input" value={invite.role} onChange={(e) => setInvite({ ...invite, role: e.target.value })}>
                    <option value="cashier">Cashier: redeems, voids their own</option>
                    <option value="manager">Manager: also voids anyone’s</option>
                    <option value="owner">Owner</option>
                  </select>
                  <label>Places (none ticked: all of them)</label>
                  {sel.venue_ids.map((id) => (
                    <label key={id} className="check" style={{ margin: '4px 0' }}>
                      <input type="checkbox" checked={invite.venues.includes(id)}
                        onChange={(e) => setInvite({ ...invite, venues: e.target.checked ? [...invite.venues, id] : invite.venues.filter((x) => x !== id) })} />
                      {venueName(id)}
                    </label>
                  ))}
                  <p><button className="btn ghost" disabled={busy || !invite.email.trim()}>Add to the counter</button></p>
                </form>
              </>
            ) : null}
          </div>
        ) : <p className="muted">Pick a partner, or add a new one.</p>}
      </div>
    </>
  );
}
