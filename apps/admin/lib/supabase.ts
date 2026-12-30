'use client';
import { createClient } from '@supabase/supabase-js';

// One browser client for the console. The session lives in this browser only; every call is a staff.*
// function that checks role, airport and the second factor in the database.
const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '';
export const supabase = createClient(url, key, {
  db: { schema: 'staff' },
  auth: { storageKey: 'hopover-staff', persistSession: true, autoRefreshToken: true },
});

/** Signs out of the console and goes to the sign-in page. */
export const signOut = () => supabase.auth.signOut().then(() => { window.location.replace('/login'); });
