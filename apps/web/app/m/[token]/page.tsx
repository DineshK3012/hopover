import type { Metadata } from 'next';

import { callPublic } from '@/lib/supabase';

// Share-meetup page (HOP-082): what a trusted contact sees. No app, no sign-in, no photos or numbers.
export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'A shared meetup · Hopover', robots: { index: false, follow: false } };

type Shared =
  | { live: false }
  | { live: true; state: 'confirmed' | 'completed' | 'cancelled'; sharer: string; other: string; place: string; landmark: string | null;
      zone: string; terminal: string; airport: string; airport_name: string; tz: string; starts_at: string; ends_by: string;
      started: boolean; over: boolean };

const time = (iso: string, tz: string) =>
  new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: tz });
const day = (iso: string, tz: string) =>
  new Date(iso).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: tz });

export default async function SharedMeetup({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const m = await callPublic<Shared>('shared_meetup', { p_token: token.slice(0, 64) }).catch((): Shared => ({ live: false }));

  if (!m.live) {
    return (
      <main>
        <div className="brand"><b>h</b>hopover</div>
        <h1>This link has <em>ended</em></h1>
        <p>Shared meetups are visible only until the meetup is over, or until the person who shared it stops sharing.</p>
        <div className="note">If you&rsquo;re worried about someone, call them. In an emergency in India, call <a href="tel:112">112</a>.</div>
      </main>
    );
  }

  const status = m.state === 'cancelled' ? { label: 'Cancelled', outline: true }
    : m.over ? { label: 'Finished', outline: true }
    : m.started ? { label: 'Happening now', live: true } : { label: 'Confirmed', live: true };

  return (
    <main>
      <div className="brand"><b>h</b>hopover</div>
      <h1>{m.sharer} is meeting <em>{m.other}</em></h1>
      <p>{m.sharer} shared this so you know where they are. It works until the meetup ends.</p>
      <section className="card" aria-label="Meetup details">
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 6 }}>
          <span className={`chip${status.outline ? ' outline' : ''}`}>{status.live ? <span className="dot" /> : null}{status.label}</span>
        </div>
        <div className="row"><span className="k">Where</span><span className="v">{m.place}{m.landmark ? `, ${m.landmark}` : ''}</span></div>
        <div className="row"><span className="k">Area</span><span className="v">Zone {m.zone}, after security</span></div>
        <div className="row"><span className="k">Airport</span><span className="v">{m.airport_name} · {m.terminal}</span></div>
        <div className="row"><span className="k">When</span>
          <span className="v mono">{day(m.starts_at, m.tz)} · {time(m.starts_at, m.tz)} – {time(m.ends_by, m.tz)}</span></div>
      </section>
      <div className="note">
        Public places inside the terminal only. If you&rsquo;re worried, call {m.sharer}. In an emergency in India, call <a href="tel:112">112</a>,
        or ask airport staff for the police desk.
      </div>
      <footer>Times are local to the airport. This page shows no photos or phone numbers.</footer>
    </main>
  );
}
