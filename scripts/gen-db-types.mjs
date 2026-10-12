// Regenerates src/types/database.ts from the linked Supabase cloud project.
// Needs SUPABASE_PROJECT_REF + SUPABASE_ACCESS_TOKEN in .env (never printed).
import { execFileSync } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';

if (existsSync('.env')) process.loadEnvFile('.env');
const ref = process.env.SUPABASE_PROJECT_REF;
if (!ref || !process.env.SUPABASE_ACCESS_TOKEN) {
  console.error(
    'db:types needs SUPABASE_PROJECT_REF and SUPABASE_ACCESS_TOKEN in .env — skipping.',
  );
  process.exit(1);
}
const types = execFileSync(
  'npx',
  ['supabase', 'gen', 'types', 'typescript', '--project-id', ref, '--schema', 'public'],
  {
    encoding: 'utf8',
    env: process.env,
  },
);
writeFileSync('src/types/database.ts', types);
console.log('Wrote src/types/database.ts');
