// Regenerates src/types/database.ts.
//   npm run db:types            from the local Supabase stack (supabase start)
//   npm run db:types -- --cloud from the cloud project (SUPABASE_PROJECT_REF + SUPABASE_ACCESS_TOKEN in .env)
import { execFileSync } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';

const cloud = process.argv.includes('--cloud');
let target;
if (!cloud) {
  // Use the explicit URL: an empty SUPABASE_DB_PASSWORD in .env otherwise breaks --local.
  if (existsSync('.env.local')) process.loadEnvFile('.env.local');
  if (!process.env.SUPABASE_DB_URL) {
    console.error('SUPABASE_DB_URL missing — run `supabase start` and create .env.local');
    process.exit(1);
  }
  target = ['--db-url', process.env.SUPABASE_DB_URL];
  delete process.env.SUPABASE_DB_PASSWORD;
} else {
  if (existsSync('.env')) process.loadEnvFile('.env');
  const ref = process.env.SUPABASE_PROJECT_REF;
  if (!ref || !process.env.SUPABASE_ACCESS_TOKEN) {
    console.error('--cloud needs SUPABASE_PROJECT_REF and SUPABASE_ACCESS_TOKEN in .env');
    process.exit(1);
  }
  target = ['--project-id', ref];
}
const types = execFileSync(
  'npx',
  ['supabase', 'gen', 'types', 'typescript', ...target, '--schema', 'public'],
  {
    encoding: 'utf8',
    env: process.env,
  },
);
writeFileSync('src/types/database.ts', types);
console.log(`Wrote src/types/database.ts (${cloud ? 'cloud' : 'local'} schema)`);
