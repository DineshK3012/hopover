// Formatting shared by the console and the counter.
export type ValueType = 'percent' | 'flat' | 'fixed_price' | 'freebie';

/** "₹90", "₹12.50". */
export const inr = (n: number) => `₹${Number.isInteger(n) ? n : n.toFixed(2)}`;
/** "15% off", "₹100 off", "For ₹149", "Freebie". */
export function valueText(o: { value_type: ValueType; value: number | null }): string {
  const v = o.value ?? 0;
  return o.value_type === 'percent' ? `${v}% off` : o.value_type === 'flat' ? `${inr(v)} off` : o.value_type === 'fixed_price' ? `For ${inr(v)}` : 'Freebie';
}
/** "30 Dec, 14:05", in a given time zone (an airport's) or the browser's. */
export const when = (iso: string, tz?: string) =>
  new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: tz });
/** "14:05", in a given time zone or the browser's. */
export const clock = (iso: string, tz?: string) => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: tz });
