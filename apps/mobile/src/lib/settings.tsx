// Your settings (kit "Settings"), read once after sign-in and shared with the screens that use them.
import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';

import { rpc, type Intent } from './api';
import { PROFILE_MESSAGES } from './profile';
import { setClockFormat } from './time';

export type NotifyKind = 'likes' | 'matches' | 'messages' | 'meetups' | 'time';
export type Settings = {
  reduced_motion: boolean; time_format: '24h' | '12h'; notify: Record<NotifyKind, boolean>;
  /** Masked: "+91 ••••• ••210". */
  phone: string | null; selfie_verified: boolean; verified_only: boolean;
  profiles: { intent: Intent; visible: boolean }[];
};
type Patch = Partial<{ reduced_motion: boolean; time_format: Settings['time_format']; notify: Partial<Settings['notify']> }>;

type State = { settings: Settings | null; reload: () => Promise<void>; save: (p: Patch) => Promise<void> };
const Ctx = createContext<State>({ settings: null, reload: async () => undefined, save: async () => undefined });

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings | null>(null);
  const reload = useCallback(async () => {
    setSettings(await rpc<Settings>('my_settings', undefined, PROFILE_MESSAGES));
  }, []);
  useEffect(() => { void Promise.resolve().then(reload).catch(() => undefined); }, [reload]);

  /** Shows the change at once and saves it; puts it back if saving fails. */
  const save = useCallback(async (p: Patch) => {
    if (!settings) return;
    const before = settings;
    const next = { ...settings, ...p, notify: { ...settings.notify, ...p.notify } };
    setClockFormat(next.time_format);   // before the re-render, so times on screen change with it
    setSettings(next);
    try { await rpc<void>('save_settings', { p }, PROFILE_MESSAGES); }
    catch (e) { setClockFormat(before.time_format); setSettings(before); throw e; }
  }, [settings]);

  const format = settings?.time_format ?? '24h';
  useEffect(() => { setClockFormat(format); }, [format]);   // after a reload
  const value = useMemo(() => ({ settings, reload, save }), [settings, reload, save]);
  return <Ctx value={value}>{children}</Ctx>;
}

export const useSettings = () => use(Ctx);
/** The app's own "Reduced motion" switch (the phone's setting is honoured as well). */
export const useReducedMotion = () => use(Ctx).settings?.reduced_motion ?? false;
