import { useFocusEffect } from 'expo-router';
import { createContext, use, useCallback, useEffect, useState, type ReactNode } from 'react';

import { useAuth } from './auth';
import { badges, listen } from './chat';
import { useTrip } from './use-trip';

type Tabs = ReturnType<typeof useTrip> & {
  badges: { unread: number; likes: number };
  refreshBadges: () => void;
};
const TabsContext = createContext<Tabs | null>(null);

/**
 * Shared by the four tabs and the tab bar: the live trip (one clock, one expiry check) and the
 * unread / likes badges, refreshed on focus and when a message hint arrives on "user:<id>".
 */
export function TabsProvider({ children }: { children: ReactNode }) {
  const trip = useTrip();
  const { session } = useAuth();
  const uid = session?.user.id;
  const [counts, setCounts] = useState({ unread: 0, likes: 0 });
  const refreshBadges = useCallback(() => { badges().then(setCounts).catch(() => undefined); }, []);

  useFocusEffect(refreshBadges);
  useEffect(() => {
    if (!uid) return;
    Promise.resolve().then(refreshBadges);
    return listen(`user:${uid}`, { msg: refreshBadges });
  }, [uid, refreshBadges]);

  return <TabsContext value={{ ...trip, badges: counts, refreshBadges }}>{children}</TabsContext>;
}

export function useTabs(): Tabs {
  const v = use(TabsContext);
  if (!v) throw new Error('useTabs outside TabsProvider');
  return v;
}
