// Fails if anything secret ended up in the browser bundle (dist/client). Run after `npm run build`.
// Checks the actual values of server-only secrets (from .env.local/.env and
// supabase/functions/.env) plus well-known secret patterns. Never prints a value.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

for (const f of ['.env.local', '.env']) if (existsSync(f)) process.loadEnvFile(f);

const secrets = new Map();
const add = (name, value) => value && value.trim().length >= 12 && secrets.set(name, value.trim());
add('SUPABASE_SERVICE_ROLE_KEY', process.env.SUPABASE_SERVICE_ROLE_KEY);
add('SUPABASE_ACCESS_TOKEN', process.env.SUPABASE_ACCESS_TOKEN);
for (const f of ['supabase/functions/.env']) {
  if (!existsSync(f)) continue;
  for (const line of readFileSync(f, 'utf8').split('\n')) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m) add(m[1], m[2].replace(/^["']|["']$/g, ''));
  }
}

const PATTERNS = [
  /rzp_live_[A-Za-z0-9]{8,}/,
  /sk_live_[A-Za-z0-9]{8,}/,
  /-----BEGIN (RSA |EC )?PRIVATE KEY-----/,
  /\bservice_role\b/,
  /\b(RAZORPAY_KEY_SECRET|RAZORPAY_WEBHOOK_SECRET|ORDER_TOKEN_SECRET|SUPABASE_SERVICE_ROLE_KEY)\b/,
];

const root = 'dist/client';
if (!existsSync(root)) {
  console.error('dist/client not found — run `npm run build` first.');
  process.exit(2);
}
const files = [];
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = path.join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(m?js|html|css|json|map|txt|xml|webmanifest)$/.test(name)) files.push(p);
  }
})(root);

const problems = [];
for (const file of files) {
  const text = readFileSync(file, 'utf8');
  for (const [name, value] of secrets)
    if (text.includes(value)) problems.push(`${file}: value of ${name}`);
  for (const re of PATTERNS) if (re.test(text)) problems.push(`${file}: matches ${re}`);
}
if (problems.length) {
  console.error(`Secret scan FAILED:\n  ${problems.join('\n  ')}`);
  process.exit(1);
}
console.log(
  `Secret scan passed: ${files.length} client files, ${secrets.size} secret values + ${PATTERNS.length} patterns checked.`,
);
