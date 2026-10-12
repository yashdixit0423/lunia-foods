// Runs supabase/tests/*.test.sql. Every test file runs in a transaction and
// rolls back, so it is safe against a live development database.
//
//   npm run test:db            throwaway Postgres: initdb → Supabase shim → migrations → tests
//   npm run test:db:supabase   the local Supabase stack (`supabase start`), migrations already applied
//
// Needs Postgres client binaries (psql; plus initdb/pg_ctl for the throwaway mode) on PATH or in PG_BIN.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const PG_BIN = process.env.PG_BIN ?? '';
const bin = (name) => (PG_BIN ? path.join(PG_BIN, name) : name);
const useSupabase = process.argv.includes('--supabase');

function makePsql(env, extraArgs = []) {
  return (file) => {
    const r = spawnSync(
      bin('psql'),
      ['-X', '-q', '-v', 'ON_ERROR_STOP=1', ...extraArgs, '-f', file],
      {
        env,
        encoding: 'utf8',
      },
    );
    const out = `${r.stdout}${r.stderr}`;
    if (r.status !== 0) throw new Error(`${file} failed:\n${out}`);
    return out;
  };
}

function runTests(psql) {
  const tests = readdirSync('supabase/tests')
    .filter((f) => f.endsWith('.test.sql'))
    .sort();
  let passed = 0;
  let failed = false;
  for (const t of tests) {
    try {
      const out = psql(path.join('supabase/tests', t));
      const oks = out.split('\n').filter((l) => l.includes('ok - '));
      passed += oks.length;
      console.log(`✓ ${t} (${oks.length} assertions)`);
    } catch (err) {
      failed = true;
      console.error(`✗ ${t}\n${err.message}`);
    }
  }
  console.log(`\n${passed} SQL assertions passed${failed ? ', with failures' : ''}`);
  return failed;
}

let failed;

if (useSupabase) {
  // Highest precedence first: loadEnvFile never overrides an already-set variable.
  for (const f of ['.env.local', '.env']) if (existsSync(f)) process.loadEnvFile(f);
  const url = process.env.SUPABASE_DB_URL;
  if (!url) {
    console.error('SUPABASE_DB_URL is not set (run `supabase start` and see .env.local).');
    process.exit(1);
  }
  if (!/@(127\.0\.0\.1|localhost):/.test(url)) {
    console.error('Refusing to run tests against a non-local database.');
    process.exit(1);
  }
  console.log('Running against the local Supabase database');
  failed = runTests(makePsql({ ...process.env }, ['-d', url]));
} else {
  const dir = mkdtempSync(path.join(process.env.TMPDIR ?? tmpdir(), 'lunia-pg-'));
  const port = String(55000 + Math.floor(Math.random() * 1000));
  const env = {
    ...process.env,
    LC_ALL: 'C',
    LANG: 'C',
    PGHOST: '127.0.0.1',
    PGPORT: port,
    PGUSER: 'postgres',
    PGDATABASE: 'postgres',
  };
  const psql = makePsql(env);
  try {
    // C locale: Homebrew Postgres refuses to start ("postmaster became
    // multithreaded") when the inherited macOS locale is not valid for it.
    execFileSync(
      bin('initdb'),
      ['-D', path.join(dir, 'data'), '-U', 'postgres', '--auth=trust', '-E', 'UTF8', '--locale=C'],
      { stdio: 'ignore', env },
    );
    // TCP on loopback only; no Unix socket (macOS caps socket path length).
    execFileSync(
      bin('pg_ctl'),
      [
        '-D',
        path.join(dir, 'data'),
        '-o',
        `-k '' -p ${port} -c listen_addresses=127.0.0.1`,
        '-w',
        'start',
      ],
      { stdio: 'ignore', env },
    );

    psql('supabase/tests/_supabase_shim.sql');
    const migrations = readdirSync('supabase/migrations')
      .filter((f) => f.endsWith('.sql'))
      .sort();
    for (const m of migrations) {
      psql(path.join('supabase/migrations', m));
      console.log(`applied ${m}`);
    }
    failed = runTests(psql);
  } finally {
    spawnSync(bin('pg_ctl'), ['-D', path.join(dir, 'data'), '-m', 'immediate', 'stop'], {
      stdio: 'ignore',
      env,
    });
    rmSync(dir, { recursive: true, force: true });
  }
}

process.exit(failed ? 1 : 0);
