import { useEffect } from 'react';
import { AppState } from 'react-native';

/** Runs `fn` when the app comes back to the front and every `everyMs` while it's in front. */
export function useOnForeground(fn: () => void, everyMs: number, enabled = true) {
  useEffect(() => {
    if (!enabled) return;
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') fn(); });
    const t = setInterval(() => { if (AppState.currentState === 'active') fn(); }, everyMs);
    return () => { sub.remove(); clearInterval(t); };
  }, [fn, everyMs, enabled]);
}
