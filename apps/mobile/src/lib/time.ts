/** "14:02" */
export const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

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
export const clockAt = (iso: string, tz?: string) =>
  new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: tz });
