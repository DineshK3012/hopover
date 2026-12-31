// Perks and vouchers (HOP-120…123). The server decides what's on offer and checks every code; the app
// only works out the rotating code from the display key, the same sum as partner.code_at.
import * as Crypto from 'expo-crypto';

import { rpc } from './api';

export type ValueType = 'percent' | 'flat' | 'fixed_price' | 'freebie';
export type PerkKind = 'meetup' | 'traveller';
type Value = { title: string; terms: string; value_type: ValueType; value: number | null; min_spend: number | null; max_discount: number | null };
export type Perk = Value & {
  offer_id: string; venue_id: string;
  /** A meetup offer comes with a confirmed meetup there; a traveller offer is yours on "Get offer". */
  kind: PerkKind;
  featured: boolean; funded_by: 'partner' | 'hopover';
  venue_name: string; category: string; zone_code: string; landmark: string | null; walk_min: number;
  valid_until: string; left_for_you: number;
  /** Your voucher for it, while it can still be used. */
  voucher_id: string | null;
};
export type VoucherState = 'issued' | 'redeemed' | 'voided' | 'expired';
export type Voucher = Value & {
  voucher_id: string; state: VoucherState; kind: PerkKind; for_two: boolean;
  opens_at: string; ends_at: string; tz: string; ref: string;
  meetup_id: string | null; match_id: string | null; other_name: string | null;
  venue: { name: string; zone_code: string; landmark: string | null };
  redemption: { bill: number | null; discount: number | null; pays: number | null; at: string } | null;
};

const MESSAGES: Record<string, string> = {
  no_live_session: 'Check in at the airport to use perks.',
  offer_not_found: 'This offer isn’t available.',
  offer_not_here: 'This offer has run out or isn’t on right now.',
  offer_limit: 'You’ve already used this offer.',
  no_time: 'Your free time is nearly over, so there’s no time to use this.',
  voucher_not_found: 'This voucher isn’t available.',
  voucher_expired: 'This voucher has expired.',
  voucher_voided: 'This voucher was cancelled with its meetup.',
  voucher_redeemed: 'This voucher has been used.',
  voucher_not_yet: 'The code shows 15 minutes before your meetup.',
  not_here: 'The code shows while you’re checked in at this terminal.',
};
const call = <T>(fn: string, args?: Record<string, unknown>) => rpc<T>(fn, args, MESSAGES);

export const perks = () => call<Perk[]>('perks');
export const claimOffer = (p: Pick<Perk, 'offer_id' | 'venue_id'>) => call<string>('claim_offer', { p_offer: p.offer_id, p_venue: p.venue_id });
export const voucher = (id: string) => call<Voucher>('voucher', { p_voucher: id });
export const myVouchers = () => call<Voucher[]>('my_vouchers');
export const voucherKey = (id: string) => call<{ key: string; server_now: string }>('voucher_key', { p_voucher: id });

/** How long each code lasts (partner.step_now). */
export const STEP_MS = 30_000;
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
/** The 6 characters for a 30-second step (partner.code_at). */
export async function codeAt(keyHex: string, step: number): Promise<string> {
  const hex = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `${keyHex}:${step}`);
  let out = '';
  for (let i = 0; i < 6; i++) out += ALPHABET[parseInt(hex.slice(i * 2, i * 2 + 2), 16) % 31];
  return out;
}

export const inr = (n: number) => `₹${Number.isInteger(n) ? n : n.toFixed(2)}`;
/** The small print under an offer's title: "Up to ₹300 off · min. spend ₹200". */
export function limits(v: Value): string {
  return [v.max_discount != null ? `up to ${inr(v.max_discount)} off` : null, v.min_spend != null ? `min. spend ${inr(v.min_spend)}` : null]
    .filter(Boolean).join(' · ');
}
