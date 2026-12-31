#!/usr/bin/env node
// Adds a test partner with three offers at the test airport (ZZT) in the LOCAL database, so the Perks
// screen, meetup vouchers and the counter page have something to show. Test data only: no real business.
//   pnpm test-perks            add (or reset) the partner and its offers
//   pnpm test-perks --remove   take them away again (pnpm test-airport does this before it rebuilds the venues)
// Needs `pnpm test-airport` first.
import { execFileSync } from 'node:child_process';

const DB = process.env.SUPABASE_DB_CONTAINER ?? 'supabase_db_hopover';
const PARTNER = '7e570000-0000-4000-8000-000000000300';
const venue = (i) => `7e570000-0000-4000-8000-0000000002${i}0`;   // test-airport.mjs: 0 Café North, 1 Bookshop, 2 Coffee Bar
const offer = (i) => `7e570000-0000-4000-8000-00000000031${i}`;
const COUNTER = '7e570000-0000-4000-8000-000000000400';   // a cashier for the counter page: counter@example.test

const psql = (sql) => execFileSync('docker', ['exec', '-i', DB, 'psql', '-q', '-tA', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', 'postgres'],
  { input: sql, encoding: 'utf8' });

const remove = `
delete from ops.notifications where kind = 'perk' and ref in (select v.id::text from partner.vouchers v join partner.offers o on o.id = v.offer_id where o.partner_id = '${PARTNER}');
delete from finance.ledger where partner_id = '${PARTNER}';
delete from partner.redemptions r using partner.vouchers v where r.voucher_id = v.id and v.offer_id in (select id from partner.offers where partner_id = '${PARTNER}');
delete from partner.vouchers where offer_id in (select id from partner.offers where partner_id = '${PARTNER}');
delete from partner.offers where partner_id = '${PARTNER}';
delete from partner.partner_users where partner_id = '${PARTNER}';
update geo.venues set partner_id = null where partner_id = '${PARTNER}';
delete from partner.partners where id = '${PARTNER}';`;

if (process.argv.includes('--remove')) {
  psql(remove);
  console.log('Test perks removed.');
  process.exit(0);
}
if (!psql(`select 1 from geo.venues where id = '${venue(0)}'`).trim()) {
  console.error('No test airport yet. Run: pnpm test-airport --lat <lat> --lng <lng>');
  process.exit(1);
}

const valid = `tstzrange(now() - interval '1 day', now() + interval '60 days')`;
psql(`${remove}
insert into partner.partners (id, legal_name, brand_name, kind, billing_email, kyc_state, rate_card)
values ('${PARTNER}', 'Test Coffee Co (test data)', 'Test Coffee Co', 'venue', 'billing@example.test', 'verified', '{"per_redemption_inr":20}');
update geo.venues set partner_id = '${PARTNER}' where id in ('${venue(0)}', '${venue(1)}', '${venue(2)}');
insert into partner.offers (id, partner_id, scope, title, terms, value_type, value, max_discount, valid, fee, state, is_featured, per_user_limit) values
 ('${offer(1)}', '${PARTNER}', 'meetup_pair', '15% off for two', 'Dine-in only. Up to ₹300 off. One per meetup.', 'percent', 15, 300, ${valid}, '{"type":"flat","inr":20}', 'live', false, 3),
 ('${offer(2)}', '${PARTNER}', 'traveller', 'Free cookie with any coffee', 'One per traveller. While stocks last.', 'freebie', null, null, ${valid}, '{"type":"flat","inr":10}', 'live', true, 1),
 ('${offer(3)}', '${PARTNER}', 'traveller', '10% off any book', 'Not on magazines. One per traveller.', 'percent', 10, 200, ${valid}, '{"type":"percent","pct":5}', 'live', false, 1);
insert into partner.offer_venues values
 ('${offer(1)}', '${venue(0)}'), ('${offer(1)}', '${venue(2)}'), ('${offer(2)}', '${venue(0)}'), ('${offer(3)}', '${venue(1)}');
insert into auth.users (id, aud, role, email, email_confirmed_at, instance_id)
values ('${COUNTER}', 'authenticated', 'authenticated', 'counter@example.test', now(), '00000000-0000-0000-0000-000000000000')
on conflict (id) do nothing;
insert into partner.partner_users (partner_id, user_id, role) values ('${PARTNER}', '${COUNTER}', 'cashier');`);
console.log('Test Coffee Co added: a meetup offer at Test Café North and Test Coffee Bar, a free cookie at Test Café North (featured), 10% off at Test Bookshop. Counter cashier: counter@example.test.');
