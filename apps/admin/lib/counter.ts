'use client';
import { createClient } from '@supabase/supabase-js';

import { inr, type ValueType } from './format';
import { makeCall } from './rpc';

export { clock, inr } from './format';

// The counter page's own client and session, kept apart from the staff console's: counter staff sign
// in with an email code and only reach the api.counter_* and voucher functions, which check their
// partner role and outlet in the database. They never see a traveller's name, photo or intent.
export const counter = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '', process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '', {
  db: { schema: 'api' },
  auth: { storageKey: 'hopover-counter', persistSession: true, autoRefreshToken: true },
});

const MESSAGES: Record<string, string> = {
  not_partner_staff: 'This account can’t redeem at this place. Ask your manager to add you.',
  code_not_valid: 'That code didn’t work. Ask the guest to show the code on their screen now.',
  voucher_redeemed: 'This voucher has already been used.', voucher_voided: 'This voucher was cancelled.',
  voucher_expired: 'This voucher has expired.', voucher_not_yet: 'This voucher isn’t open yet.',
  check_again: 'Scan or type the code again.', bill_needed: 'Enter the bill before the discount.',
  below_min_spend: 'The bill is below this offer’s minimum spend.', too_late: 'Redemptions can be voided for 10 minutes only.',
  reason_needed: 'Say why you’re voiding it.', not_allowed: 'Only a manager can void someone else’s redemption.',
  already_voided: 'Already voided.', not_authenticated: 'Sign in again.',
};
const call = makeCall(counter, MESSAGES);

export type Outlet = { venue_id: string; name: string; zone_code: string; partner: string; role: 'owner' | 'manager' | 'cashier' };
export type Checked = {
  voucher_id: string; title: string; terms: string; value_type: ValueType; value: number | null;
  min_spend: number | null; max_discount: number | null; for_two: boolean; ends_at: string; ref: string; tz: string;
};
export type Redeemed = { redemption_id: string; offer_title: string; discount: number | null; pays: number | null; ref: string };
export type TodayRow = { redemption_id: string; at: string; title: string; bill: number | null; discount: number | null; ref: string; voided: boolean; can_void: boolean };

export const claim = () => call<number>('counter_claim');
export const outlets = () => call<Outlet[]>('counter_outlets');
export const checkVoucher = (value: string, venue: string) => call<Checked>('check_voucher', { p_value: value, p_venue: venue });
export const redeem = (voucher: string, venue: string, bill: number | null) =>
  call<Redeemed[]>('redeem_voucher', { p_voucher: voucher, p_venue: venue, p_bill: bill }).then((r) => r[0]!);
export const today = (venue: string) => call<TodayRow[]>('counter_today', { p_venue: venue });
export const voidRedemption = (id: string, reason: string) => call<void>('void_redemption', { p_redemption: id, p_reason: reason });

/** The discount and what the guest pays, worked out by the server with the same sum as the redemption. */
export const preview = (voucher: string, venue: string, bill: number | null) =>
  call<{ discount: number | null; pays: number | null }>('preview_redemption', { p_voucher: voucher, p_venue: venue, p_bill: bill });
/** What to apply on the till: "HOPOVER 15%", "HOPOVER ₹100", "HOPOVER ₹149 PRICE", "HOPOVER FREE". */
export function tillName(c: Checked): string {
  const v = c.value ?? 0;
  return `HOPOVER ${c.value_type === 'percent' ? `${v}%` : c.value_type === 'flat' ? inr(v) : c.value_type === 'fixed_price' ? `${inr(v)} PRICE` : 'FREE'}`;
}
