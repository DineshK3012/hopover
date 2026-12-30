// 24 h ("14:02") or 12 h ("2:02 pm"), from Settings.
let twelve = false;
export const setClockFormat = (f: '24h' | '12h') => { twelve = f === '12h'; };
/** A clock time in a given format (Settings shows its example with this). */
export const clockText = (h: number, m: number, f: '24h' | '12h') => {
  const mm = String(m).padStart(2, '0');
  return f === '12h' ? `${h % 12 || 12}:${mm} ${h < 12 ? 'am' : 'pm'}` : `${String(h).padStart(2, '0')}:${mm}`;
};
// Screens read the format when they draw, so a change shows on screens opened after it.
const fmt = (h: number, m: number) => clockText(h, m, twelve ? '12h' : '24h');

/** "14:02", or "2:02 pm" with the 12 h setting. */
export const hhmm = (d: Date) => fmt(d.getHours(), d.getMinutes());

const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();
/** "Today" or "3 Dec". */
export const dayLabel = (d: Date, now = new Date()) =>
  (sameDay(d, now) ? 'Today' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }));
/** For a list row: the time today, the day before. */
export const when = (iso: string, now = new Date()) => {
  const d = new Date(iso);
  return sameDay(d, now) ? hhmm(d) : dayLabel(d, now);
};
/** "3 Dec", or "3 Dec 2026" with the year. */
export const shortDate = (d: Date, withYear = false) =>
  d.toLocaleDateString('en-GB', withYear ? { day: 'numeric', month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short' });
/** "14:02" at a given time zone (an airport's), whatever the phone is set to. */
export const clockAt = (iso: string, tz?: string) => {
  const [h, m] = new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: tz }).split(':').map(Number);
  return fmt(h! % 24, m!);
};
