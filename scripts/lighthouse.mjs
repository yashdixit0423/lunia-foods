// Runs Lighthouse (mobile + desktop) against the production build served by
// `astro preview`, and appends results to docs/LIGHTHOUSE.md.
// Usage: node scripts/lighthouse.mjs [label] [path...]   (CHROME_PATH to pick a browser)
import { spawn, execFileSync } from 'node:child_process';
import { appendFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const [label = 'run', ...paths] = process.argv.slice(2);
const routes = paths.length ? paths : ['/'];
const PORT = 4331;
const PROXY_PORT = 4334; // compression in front of `astro preview`, like a real host
const out = mkdtempSync(path.join(process.env.TMPDIR ?? tmpdir(), 'lh-'));

const server = spawn('npx', ['astro', 'preview', '--port', String(PORT), '--ignore-lock'], {
  stdio: 'ignore',
});
const proxy = spawn('node', ['scripts/gzip-proxy.mjs', String(PROXY_PORT), String(PORT)], {
  stdio: 'ignore',
});
await new Promise((r) => setTimeout(r, 3000));

const rows = [];
try {
  for (const route of routes) {
    for (const preset of ['mobile', 'desktop']) {
      const file = path.join(out, `${preset}.json`);
      const args = [
        'lighthouse',
        `http://localhost:${PROXY_PORT}${route}`,
        '--quiet',
        '--output=json',
        `--output-path=${file}`,
        '--chrome-flags=--headless=new --no-sandbox',
        '--only-categories=performance,accessibility,best-practices,seo',
      ];
      if (preset === 'desktop') args.push('--preset=desktop');
      execFileSync('npx', args, { stdio: 'inherit' });
      const lhr = JSON.parse(readFileSync(file, 'utf8'));
      // A null score means Lighthouse could not compute it — never report that as 0.
      const score = (k) => {
        const v = lhr.categories[k]?.score;
        if (v != null) return Math.round(v * 100);
        const failed = Object.values(lhr.audits).find((a) => a.errorMessage);
        return `n/a${failed ? ` (${failed.id}: ${failed.errorMessage.match(/\(([A-Z_]+)\)/)?.[1] ?? 'error'})` : ''}`;
      };
      const audit = (k) => lhr.audits[k]?.displayValue ?? '—';
      rows.push(
        `| ${route} | ${preset} | ${score('performance')} | ${score('accessibility')} | ${score('best-practices')} | ${score('seo')} | ${audit('largest-contentful-paint')} | ${audit('cumulative-layout-shift')} | ${audit('total-byte-weight')} |`,
      );
    }
  }
} finally {
  server.kill();
  proxy.kill();
  rmSync(out, { recursive: true, force: true });
}

const table = [
  '',
  `### ${label} — ${new Date().toISOString().slice(0, 10)}`,
  '',
  '| Route | Device | Perf | A11y | Best practices | SEO | LCP | CLS | Transfer |',
  '| --- | --- | --- | --- | --- | --- | --- | --- | --- |',
  ...rows,
  '',
].join('\n');
appendFileSync('docs/LIGHTHOUSE.md', table);
execFileSync('npx', ['prettier', '--write', 'docs/LIGHTHOUSE.md'], { stdio: 'ignore' });
console.log(table);
