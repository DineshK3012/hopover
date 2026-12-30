#!/usr/bin/env node
// Adds a staff member to the LOCAL Supabase: `pnpm add-staff <email> <role,role…>`.
// Roles: support, moderator, operations, partner_manager, finance, admin. There's no staff sign-up page;
// in the hosted setup staff are added the same way by an admin. Local only: refuses any other host.
import { execFileSync } from 'node:child_process';

const [email, rolesArg = 'moderator'] = process.argv.slice(2);
const ROLES = ['support', 'moderator', 'operations', 'partner_manager', 'finance', 'admin'];
const roles = rolesArg.split(',').map((r) => r.trim()).filter(Boolean);
if (!email || !/^[^@\s]+@[^@\s]+$/.test(email) || roles.some((r) => !ROLES.includes(r))) {
  console.error(`Usage: pnpm add-staff <email> <roles>   roles: ${ROLES.join(', ')}`);
  process.exit(1);
}

const env = Object.fromEntries(execFileSync('supabase', ['status', '-o', 'env'], { encoding: 'utf8' })
  .split('\n').map((l) => l.match(/^([A-Z_]+)="?(.*?)"?$/)).filter(Boolean).map((m) => [m[1], m[2]]));
const api = env.API_URL;
if (!api || !/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(api)) { console.error('Local Supabase only.'); process.exit(1); }
const key = env.SECRET_KEY || env.SERVICE_ROLE_KEY;

const res = await fetch(`${api}/auth/v1/admin/users`, {
  method: 'POST', headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({ email, email_confirm: true }),
});
let id = (await res.json().catch(() => ({}))).id;
if (!id) {   // already a user: look it up
  const list = await fetch(`${api}/auth/v1/admin/users?per_page=1000`, { headers: { apikey: key, Authorization: `Bearer ${key}` } }).then((r) => r.json());
  id = list.users?.find((u) => u.email === email)?.id;
}
if (!id) { console.error('Could not create the user.'); process.exit(1); }

const q = (s) => `'${s.replaceAll("'", "''")}'`;
execFileSync('docker', ['exec', '-i', 'supabase_db_hopover', 'psql', '-q', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', 'postgres'], {
  input: `insert into ops.staff (user_id, roles) values (${q(id)}, ${q(`{${roles.join(',')}}`)})
          on conflict (user_id) do update set roles = excluded.roles, active = true;`,
});
console.log(`${email} is staff (${roles.join(', ')}). Sign in at http://localhost:3001 with an email code;
the code arrives in the local inbox at ${env.INBUCKET_URL || env.MAILPIT_URL || 'http://127.0.0.1:54324'}.`);
