'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { createContext, use, useEffect, useState, type ReactNode } from 'react';

import { me as loadMe, type Me } from '@/lib/staff';
import { signOut, supabase } from '@/lib/supabase';

const MeContext = createContext<Me | null>(null);
export const useStaff = () => use(MeContext);

const NAV: { href: string; label: string; soon?: boolean }[] = [
  { href: '/', label: 'Overview' },
  { href: '/moderation', label: 'Moderation' },
  { href: '/support', label: 'Support' },
  { href: '/complaints', label: 'Complaints' },
  { href: '/places', label: 'Airports and venues' },
  { href: '/partners', label: 'Partners' },
  { href: '/offers', label: 'Offer review' },
];

/**
 * Every console page sits in this: it sends you to sign-in without a session or the second factor,
 * shows a plain refusal to non-staff, and draws the kit's left nav.
 */
export function Shell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const [me, setMe] = useState<Me | null>(null);
  const [refused, setRefused] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    (async () => {
      const { data } = await supabase.auth.getSession();
      if (!data.session) { router.replace('/login'); return; }
      try {
        const m = await loadMe();
        if (!live) return;
        if (!m.mfa) { router.replace('/login'); return; }
        setMe(m);
      } catch (e) { if (live) setRefused((e as Error).message); }
    })();
    return () => { live = false; };
  }, [router]);

  if (refused) {
    return <main className="center"><h1>Not available</h1><p className="muted">{refused}</p>
      <button className="btn ghost" onClick={() => void signOut()}>Sign out</button></main>;
  }
  if (!me) return <main className="center"><p className="muted">Loading…</p></main>;

  return (
    <MeContext value={me}>
      <div className="shell">
        <nav className="side" aria-label="Console">
          <div className="brand"><b>h</b> hopover <span className="muted">Admin</span></div>
          {NAV.map((n) => n.soon
            ? <span key={n.href} className="nav soon" aria-disabled="true">{n.label}<small>soon</small></span>
            : <Link key={n.href} href={n.href} className={`nav ${path === n.href || (n.href !== '/' && path.startsWith(n.href)) || (n.href === '/moderation' && path.startsWith('/cases')) ? 'on' : ''}`}>{n.label}</Link>)}
          <div className="who">
            <div><b>{me.name}</b><span className="muted">{me.roles.join(', ')}</span></div>
            <button className="btn ghost sm" onClick={() => void signOut()}>Sign out</button>
          </div>
        </nav>
        <main className="page">{children}</main>
      </div>
    </MeContext>
  );
}
