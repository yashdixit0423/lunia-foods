// Grant (or revoke) the admin/staff role. The ONLY way to create an admin: there
// is no public admin sign-up. Runs locally with the service-role key.
//
//   node scripts/grant-admin.mjs <email> [--role admin|staff] [--revoke]
//   node scripts/grant-admin.mjs <email> --create --password-file <path>
//
// --create makes the auth user if it doesn't exist. The password comes from
// ADMIN_PASSWORD, or (with --password-file) is generated and written to that file
// with 0600 permissions. It is never printed.
import { randomBytes } from 'node:crypto';
import { existsSync, writeFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';

for (const f of ['.env.local', '.env']) if (existsSync(f)) process.loadEnvFile(f);
const args = process.argv.slice(2);
const email = args.find((a) => !a.startsWith('--') && a.includes('@'));
const flag = (name) => args.includes(`--${name}`);
const value = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const role = value('role') ?? 'admin';

if (!email || !['admin', 'staff'].includes(role)) {
  console.error(
    'usage: grant-admin.mjs <email> [--role admin|staff] [--revoke] [--create --password-file <path>]',
  );
  process.exit(1);
}
const url = process.env.PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error('Needs PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (.env / .env.local).');
  process.exit(1);
}
const db = createClient(url, key, { auth: { persistSession: false } });

async function findUser(addr) {
  for (let page = 1; page < 50; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const hit = data.users.find((u) => u.email?.toLowerCase() === addr.toLowerCase());
    if (hit || data.users.length < 200) return hit ?? null;
  }
  return null;
}

let user = await findUser(email);
if (!user && flag('create')) {
  let password = process.env.ADMIN_PASSWORD;
  const file = value('password-file');
  if (!password) {
    if (!file) {
      console.error(
        '--create needs ADMIN_PASSWORD or --password-file <path> (a generated password is written there).',
      );
      process.exit(1);
    }
    password = randomBytes(18).toString('base64url');
    writeFileSync(file, `ADMIN_EMAIL=${email}\nADMIN_PASSWORD=${password}\n`, { mode: 0o600 });
  }
  const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw error;
  user = data.user;
  console.log(
    `Created user ${email}${file && !process.env.ADMIN_PASSWORD ? ` (password written to ${file})` : ''}`,
  );
}
if (!user) {
  console.error(
    `No user with email ${email}. Ask them to create an account first, or pass --create.`,
  );
  process.exit(1);
}

if (flag('revoke')) {
  const { error } = await db.from('user_roles').delete().eq('user_id', user.id).eq('role', role);
  if (error) throw error;
  console.log(`Revoked ${role} from ${email}`);
} else {
  const { error } = await db
    .from('user_roles')
    .upsert({ user_id: user.id, role }, { onConflict: 'user_id,role' });
  if (error) throw error;
  console.log(`Granted ${role} to ${email}`);
}
