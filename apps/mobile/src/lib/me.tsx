import { createContext, use, useCallback, useEffect, useState, type ReactNode } from 'react';

import { explain, type Intent } from './api';
import { supabase } from './supabase';

export type Gender = 'woman' | 'man' | 'nonbinary' | 'other';
export type MyProfile = {
  intent: Intent; gender: Gender | null; show_me: Gender[] | null;
  role_title: string | null; industry: string | null; company_name: string | null; show_company: boolean;
  can_help_with: string[]; looking_for: string[]; photos: number; prompts: number;
  /** "Profile 80%"; whether "Show me" is on; the main photo's storage key. */
  completeness: number; visible: boolean; main_photo: string | null;
  /** Complete enough to go live (photos, prompts or role). */
  ready: boolean;
};

/** "Who you'd like to meet" choices (sign-up and Edit profile). */
export const SHOW_ME: { v: Gender[]; label: string }[] = [
  { v: ['woman'], label: 'Women' }, { v: ['man'], label: 'Men' }, { v: ['woman', 'man', 'nonbinary', 'other'], label: 'Everyone' },
];
export const sameGenders = (a: Gender[] | null | undefined, b: Gender[]) => !!a && a.length === b.length && b.every((g) => a.includes(g));
export type Me =
  | { has_account: false; age_blocked: boolean }
  | { has_account: true; state: 'onboarding' | 'active' | 'paused' | 'suspended' | 'banned' | 'deleting' | 'deleted';
      first_name: string; age: number; house_rules_version: number | null;
      /** The house rules reminder is due (last shown over 90 days ago). */
      rules_due: boolean; profiles: MyProfile[] };

type MeState = { me: Me | null; error: string | null; refresh: () => Promise<Me | null> };
const MeContext = createContext<MeState>({ me: null, error: null, refresh: async () => null });

export function MeProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [error, setError] = useState<string | null>(null);
  const refresh = useCallback(async () => {
    const { data, error } = await supabase.rpc('me');
    if (error) { setError(explain(error)); return null; }
    setError(null);
    setMe(data as Me);
    return data as Me;
  }, []);
  useEffect(() => { void Promise.resolve().then(refresh); }, [refresh]);
  return <MeContext value={{ me, error, refresh }}>{children}</MeContext>;
}

export const useMe = () => use(MeContext);

export const profileOf = (me: Me | null, intent: Intent) =>
  me && me.has_account ? me.profiles.find((p) => p.intent === intent) : undefined;

/**
 * The first sign-up step still to do, so people resume where they left off (HOP-023).
 * Order follows the kit: name → birthday → intent → photos → prompts → networking → house rules.
 */
export type Step = 'name' | 'intent' | 'photos' | 'prompts' | 'networking' | 'rules' | 'age-blocked' | 'done';
export function nextStep(me: Me): Step {
  if (!me.has_account) return me.age_blocked ? 'age-blocked' : 'name';
  if (me.state === 'active') return 'done';
  const dating = profileOf(me, 'dating');
  const networking = profileOf(me, 'networking');
  if (!dating && !networking) return 'intent';
  if (dating && dating.photos < 3) return 'photos';
  if (dating && dating.prompts < 2) return 'prompts';
  if (networking && (!networking.role_title || networking.photos < 1)) return 'networking';
  return 'rules';
}

export const STEPS: Step[] = ['name', 'intent', 'photos', 'prompts', 'networking', 'rules'];
