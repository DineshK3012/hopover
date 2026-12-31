#!/usr/bin/env node
// Creates a fake airport in the LOCAL database so the whole app can be tried away from an airport.
// The centre point comes from your arguments or a git-ignored .env.local, never from the repo:
//   pnpm test-airport --lat 28.6129 --lng 77.2295
//   pnpm test-airport            (reads TEST_AIRPORT_LAT / TEST_AIRPORT_LNG from .env.local)
//   pnpm test-airport --remove
// Layout: one 500 m square "terminal" split into four zones. A and B are domestic airside,
// C and D international airside, like DEL T3 after Pier C changed in Sept 2026.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const env = {};
if (existsSync('.env.local')) {
  for (const line of readFileSync('.env.local', 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.+?)\s*$/);
    if (m) env[m[1]] = m[2];
  }
}

const AIRPORT_ID = '7e570000-0000-4000-8000-000000000001';
const TERMINAL_ID = '7e570000-0000-4000-8000-000000000002';
const DB_CONTAINER = process.env.SUPABASE_DB_CONTAINER ?? 'supabase_db_hopover';

function psql(sql) {
  execFileSync('docker', ['exec', '-i', DB_CONTAINER, 'psql', '-q', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', 'postgres'],
    { input: sql, stdio: ['pipe', 'inherit', 'inherit'] });
}

// Test perks hang off these venues: test-perks owns them, so it takes them away first.
const removePerks = () => execFileSync(process.execPath, [new URL('./test-perks.mjs', import.meta.url).pathname, '--remove'], { stdio: 'inherit' });
const remove = `
delete from geo.venues v using geo.zones z where v.zone_id = z.id and z.terminal_id = '${TERMINAL_ID}';
delete from geo.help_desks h using geo.zones z where h.zone_id = z.id and z.terminal_id = '${TERMINAL_ID}';
delete from trip.sessions where terminal_id = '${TERMINAL_ID}';
delete from geo.gates where terminal_id = '${TERMINAL_ID}';
delete from geo.walk_times w using geo.zones z where w.from_zone = z.id and z.terminal_id = '${TERMINAL_ID}';
delete from geo.zones where terminal_id = '${TERMINAL_ID}';
delete from geo.terminals where id = '${TERMINAL_ID}';
delete from geo.airports where id = '${AIRPORT_ID}';
`;

if (args.includes('--remove')) {
  removePerks();
  psql(remove);
  console.log('Test airport removed.');
  process.exit(0);
}

const lat = Number(flag('lat') ?? env.TEST_AIRPORT_LAT);
const lng = Number(flag('lng') ?? env.TEST_AIRPORT_LNG);
if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 85 || Math.abs(lng) > 180) {
  console.error('Give a centre point: --lat <deg> --lng <deg>, or TEST_AIRPORT_LAT / TEST_AIRPORT_LNG in .env.local');
  process.exit(1);
}

// metres → degrees around the centre
const dLat = (m) => m / 111_320;
const dLng = (m) => m / (111_320 * Math.cos((lat * Math.PI) / 180));
const box = (x0, y0, x1, y1) =>
  `st_multi(st_makeenvelope(${lng + dLng(x0)},${lat + dLat(y0)},${lng + dLng(x1)},${lat + dLat(y1)},4326))::geography`;
const poly = (x0, y0, x1, y1) =>
  `st_makeenvelope(${lng + dLng(x0)},${lat + dLat(y0)},${lng + dLng(x1)},${lat + dLat(y1)},4326)::geography`;

const zones = [
  { code: 'A', label: 'Pier A', pax: 'domestic', area: [-250, 0, 0, 250], sort: 1 },
  { code: 'B', label: 'Pier B', pax: 'domestic', area: [0, 0, 250, 250], sort: 2 },
  { code: 'C', label: 'Pier C', pax: 'international', area: [-250, -250, 0, 0], sort: 3, from: '2026-09-01' },
  { code: 'D', label: 'Pier D', pax: 'international', area: [0, -250, 250, 0], sort: 4 },
];
const venues = [
  ['A', 'Test Café North', 'cafe', 'next to gate 3'],
  ['A', 'Test Bookshop', 'retail', 'opposite the toilets'],
  ['B', 'Test Coffee Bar', 'cafe', 'by the big window'],
  ['C', 'Test Brasserie', 'restaurant', 'after the duty free'],
  ['D', 'Test Lounge Café', 'cafe', 'end of the pier'],
];

const zoneSql = zones.map((z, i) => `insert into geo.zones (id, terminal_id, side, pax_area, code, label, area, sort, pier, valid_from)
  values ('7e570000-0000-4000-8000-0000000001${i}0', '${TERMINAL_ID}', 'airside', '${z.pax}', '${z.code}', '${z.label}',
          ${poly(...z.area)}, ${z.sort}, '${z.code}', ${z.from ? `'${z.from}'` : 'null'});`).join('\n');
const zoneId = (code) => `'7e570000-0000-4000-8000-0000000001${zones.findIndex((z) => z.code === code)}0'`;
const gateSql = zones.map((z) => [1, 2, 3].map((g) => {
  const ref = `${z.code}${g}`;
  return `insert into geo.gates (terminal_id, zone_id, ref, pier, source) values ('${TERMINAL_ID}', ${zoneId(z.code)}, '${ref}', '${z.code}', 'test');`;
}).join('\n')).join('\n');
const venueSql = venues.map(([zc, name, cat, landmark], i) => `insert into geo.venues (id, zone_id, name, category, landmark)
  values ('7e570000-0000-4000-8000-0000000002${i}0', ${zoneId(zc)}, '${name}', '${cat}', '${landmark}');
insert into geo.venue_hours (venue_id, dow, opens, closes)
  select '7e570000-0000-4000-8000-0000000002${i}0', d, '05:00', '23:30' from generate_series(0, 6) d;`).join('\n');
// Help desks for the Emergency screen: police in B, information in A (no phone numbers: test data only).
const deskSql = [['B', 'airport_police', 'by security, next to the bookshop'], ['A', 'info', 'opposite gate A2']]
  .map(([zc, kind, landmark]) => `insert into geo.help_desks (zone_id, kind, landmark) values (${zoneId(zc)}, '${kind}', '${landmark}');`).join('\n');
const walkSql = zones.flatMap((a) => zones.map((b) => `insert into geo.walk_times values (${zoneId(a.code)}, ${zoneId(b.code)}, ${a.code === b.code ? 2 : 6});`)).join('\n');

removePerks();
psql(`
set search_path = public, extensions;
begin;
${remove}
insert into geo.airports (id, iata, icao, name, city, country_code, tz, geofence, is_live, source, is_test)
  values ('${AIRPORT_ID}', 'ZZT', null, 'Hopover Test Airport', 'Test city', 'IN', 'Asia/Kolkata', ${box(-700, -700, 700, 700)}, true, 'test', true);
insert into geo.terminals (id, airport_id, code, name, geofence, source, confidence_m)
  values ('${TERMINAL_ID}', '${AIRPORT_ID}', 'T1', 'Test Terminal', ${box(-250, -250, 250, 250)}, 'test', 50);
${zoneSql}
${gateSql}
${venueSql}
${deskSql}
${walkSql}
commit;
`);
console.log('Test airport ZZT created: 1 terminal, zones A–D (A, B domestic; C, D international), 12 gates, 5 venues, 2 help desks.');
console.log('It is a 500 m square around the point you gave. Remove it with: pnpm test-airport --remove');
