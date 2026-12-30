#!/usr/bin/env node
// Puts the four seeded test travellers (supabase/seed/01_test_people.sql) live at the test airport in
// the LOCAL database, with photos and prompts, so the discovery deck has people in it at home.
//   pnpm test-people                 put all four live
//   pnpm test-people --skip 1        leave +91 90000 00001 out (sign in as them and check in yourself)
//   pnpm test-people --watch         keep their location checks fresh (the deck needs one within 20 min)
//   pnpm test-people --remove        end their trips
// Needs `supabase start` and `pnpm test-airport` first. Photos are stock images from prototype/app/img.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const args = process.argv.slice(2);
const skip = new Set((args.includes('--skip') ? args[args.indexOf('--skip') + 1] : '').split(',').filter(Boolean).map(Number));
const DB = process.env.SUPABASE_DB_CONTAINER ?? 'supabase_db_hopover';
const TERMINAL_ID = '7e570000-0000-4000-8000-000000000002';
const zoneId = (i) => `7e570000-0000-4000-8000-0000000001${i}0`;      // test-airport.mjs: A=0, B=1
const uid = (n) => `00000000-0000-4000-8000-00000000000${n}`;

const PEOPLE = [
  { n: 1, name: 'Mila', zone: 0, mins: 120, photos: ['p2', 'l4', 'l2'], net: ['p2'],
    prompts: [['My go-to airport ritual…', 'Window seat and a sketchbook. I draw the gate crowd, never their faces.'],
              ['Best layover I’ve had…', 'Six hours in Doha, one bad coffee and a long talk about fonts.']],
    role: 'Product designer', industry: 'Travel', help: ['Design', 'Product strategy'], looking: ['Founders'] },
  { n: 2, name: 'Ryan', zone: 1, mins: 90, photos: ['p3', 'p8', 'l3'], net: [],
    prompts: [['The quickest way to win me over…', 'Share your fries at the gate.'],
              ['I’m flying to…', 'Bengaluru, for a pitch I have rehearsed far too much.']] },
  { n: 3, name: 'Asha', zone: 1, mins: 150, photos: [], net: ['p6'],
    role: 'Investor', industry: 'Venture capital', help: ['Fundraising', 'Hiring'], looking: ['Founders', 'Engineers'] },
  { n: 4, name: 'Kabir', zone: 0, mins: 75, photos: ['p11', 'p15', 'l1'], net: ['p11'],
    prompts: [['A green flag I look for…', 'Someone who reads the safety card. Every time.'],
              ['Window or aisle, and why…', 'Aisle. I am up every forty minutes for chai.']],
    role: 'Engineer', industry: 'Fintech', help: ['Engineering'], looking: ['Designers', 'Mentors'] },
].filter((p) => !skip.has(p.n));

function psql(sql) {
  return execFileSync('docker', ['exec', '-i', DB, 'psql', '-q', '-tA', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', 'postgres'],
    { input: sql, encoding: 'utf8' });
}
const q = (s) => `'${String(s).replace(/'/g, "''")}'`;
const arr = (a) => `array[${a.map(q).join(',')}]::text[]`;

const endTrips = (ids) => `update trip.sessions set state = 'ended', ended_at = now()
  where account_id in (${ids.map((n) => q(uid(n))).join(',')}) and state in ('active','hidden');`;

if (args.includes('--remove')) {
  psql(endTrips([1, 2, 3, 4].filter((n) => !skip.has(n))));
  console.log('Test travellers’ trips ended.');
  process.exit(0);
}

if (!psql(`select 1 from geo.terminals where id = ${q(TERMINAL_ID)}`).trim()) {
  console.error('No test airport yet. Run: pnpm test-airport --lat <lat> --lng <lng>');
  process.exit(1);
}

// Service key for uploading photos to the local storage service.
const env = Object.fromEntries(execFileSync('supabase', ['status', '-o', 'env'], { encoding: 'utf8' })
  .split('\n').map((l) => l.match(/^([A-Z_]+)="?(.*?)"?$/)).filter(Boolean).map((m) => [m[1], m[2]]));
const API = env.API_URL, KEY = env.SERVICE_ROLE_KEY;
if (!API || !KEY) { console.error('Could not read the local Supabase keys. Is `supabase start` running?'); process.exit(1); }

async function upload(path, file) {
  const res = await fetch(`${API}/storage/v1/object/profile-photos/${path}`, {
    method: 'POST', body: readFileSync(new URL(`../../prototype/app/img/${file}.jpg`, import.meta.url)),
    headers: { Authorization: `Bearer ${KEY}`, apikey: KEY, 'Content-Type': 'image/jpeg', 'x-upsert': 'true' },
  });
  if (!res.ok) throw new Error(`upload ${path}: ${res.status} ${await res.text()}`);
}

for (const p of PEOPLE) {
  const id = uid(p.n);
  let sql = `set search_path = public, extensions;\n`;
  for (const [intent, files] of [['dating', p.photos], ['networking', p.net]]) {
    if (!files.length) continue;
    sql += `delete from core.profile_media m using core.profiles pr where m.profile_id = pr.id and pr.account_id = ${q(id)} and pr.intent = '${intent}';\n`;
    for (const [i, f] of files.entries()) {
      const key = `${id}/seed-${intent}-${i}.jpg`;
      await upload(key, f);
      sql += `insert into core.profile_media (profile_id, storage_key, position, state)
        select id, ${q(key)}, ${i}, 'approved' from core.profiles where account_id = ${q(id)} and intent = '${intent}';\n`;
    }
  }
  if (p.prompts) {
    sql += `delete from core.profile_prompts pp using core.profiles pr where pp.profile_id = pr.id and pr.account_id = ${q(id)} and pr.intent = 'dating';\n`;
    for (const [i, [label, answer]] of p.prompts.entries()) {
      sql += `insert into core.profile_prompts (profile_id, prompt_id, answer, position)
        select pr.id, c.id, ${q(answer)}, ${i} from core.profiles pr, core.prompt_catalogue c
        where pr.account_id = ${q(id)} and pr.intent = 'dating' and c.text = ${q(label)};\n`;
    }
  }
  if (p.role) {
    sql += `update core.profiles set role_title = ${q(p.role)}, industry = ${q(p.industry)}, can_help_with = ${arr(p.help)},
      looking_for = ${arr(p.looking)}, headline = ${q(`${p.role} · ${p.industry}`)} where account_id = ${q(id)} and intent = 'networking';\n`;
  }
  sql += `${endTrips([p.n])}
    insert into trip.sessions (account_id, airport_id, terminal_id, zone_id, side, pax_area, live_intents,
                               verified_at, verify_accuracy_m, free_until, hard_expires_at)
    select ${q(id)}, t.airport_id, t.id, ${q(zoneId(p.zone))}, 'airside', 'domestic',
           (select array_agg(intent) from core.profiles where account_id = ${q(id)}),
           now(), 20, now() + interval '${p.mins} minutes', now() + interval '6 hours'
    from geo.terminals t where t.id = ${q(TERMINAL_ID)};\n`;
  psql(sql);
  console.log(`${p.name} (+91 90000 0000${p.n}) is live in Zone ${'AB'[p.zone]} for ${p.mins} min.`);
}

if (args.includes('--watch')) {
  console.log('Keeping their location checks fresh every 5 minutes. Ctrl-C to stop.');
  const ids = PEOPLE.map((p) => q(uid(p.n))).join(',');
  setInterval(() => psql(`update trip.sessions set verified_at = now() where account_id in (${ids}) and state in ('active','hidden');`), 5 * 60_000);
} else {
  console.log('Their location checks go stale after 20 minutes; run again, or add --watch.');
}
