import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { pendingCheckin } from './meetups';
import { openCheckin } from './routes';

/**
 * Safety check-in (HOP-083): 30 minutes after a meetup starts, open "How did it go?". Asked when the
 * signed-in app starts and whenever it comes back to the front, wherever you are in it. "Not now" holds
 * until the next app run; answering is remembered by the server. Push reminders come with HOP-100.
 */
export function useSafetyCheckin(enabled: boolean) {
  const asked = useRef(new Set<string>());
  useEffect(() => {
    if (!enabled) return;
    const check = () => pendingCheckin().then((m) => {
      if (!m || asked.current.has(m.meetup_id)) return;
      asked.current.add(m.meetup_id);
      openCheckin(m.meetup_id);
    }).catch(() => undefined);
    void check();
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') void check(); });
    return () => sub.remove();
  }, [enabled]);
}
