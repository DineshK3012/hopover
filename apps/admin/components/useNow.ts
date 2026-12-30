'use client';
import { useEffect, useState } from 'react';

/** The time, refreshed every 30 s (for "time left" columns). Read in an effect, never during render. */
export function useNow(): number {
  const [now, setNow] = useState(0);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 30_000);
    return () => { clearTimeout(first); clearInterval(id); };
  }, []);
  return now;
}
