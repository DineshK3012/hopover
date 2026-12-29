import type { Session } from '@supabase/supabase-js';
import { createContext, use, useEffect, useState, type ReactNode } from 'react';

import { supabase } from './supabase';

type Auth = { session: Session | null; loading: boolean };
const AuthContext = createContext<Auth>({ session: null, loading: true });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [auth, setAuth] = useState<Auth>({ session: null, loading: true });

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setAuth({ session: data.session, loading: false }));
    // Deferred: supabase-js runs this callback while it holds its auth lock, so the screens that
    // render next (and call the API) should start after the callback has returned.
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setTimeout(() => setAuth({ session, loading: false }), 0);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  return <AuthContext value={auth}>{children}</AuthContext>;
}

export const useAuth = () => use(AuthContext);

/** India numbers for the pilot: 10 digits after +91. */
export function toE164India(digits: string): string | null {
  const d = digits.replace(/\D/g, '');
  return /^[6-9]\d{9}$/.test(d) ? `+91${d}` : null;
}

export function maskPhone(e164: string): string {
  return e164.replace(/^\+?(91)(\d{2})\d{4}(\d{4})$/, '+$1 $2•••• $3');
}
