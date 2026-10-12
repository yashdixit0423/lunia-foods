// JS budget check (PLAN Phase 6.4): < 40 KB gzipped on home and product pages.
// Counts every module script a page references plus their static imports, and inline scripts.
// Usage: node scripts/js-budget.mjs [baseUrl] [path...]   (needs a running build, e.g. astro preview)
import { gzipSync } from 'node:zlib';

const BUDGET = 40 * 1024;
const [base = 'http://localhost:4331', ...args] = process.argv.slice(2);
const routes = args.length ? args : ['/'];
let failed = false;

for (const route of routes) {
  const html = await (await fetch(new URL(route, base))).text();
  const queue = [...html.matchAll(/<script[^>]*\ssrc="([^"]+)"/g)].map((m) => m[1]);
  const seen = new Set();
  let modules = 0;
  while (queue.length) {
    const src = queue.shift();
    if (seen.has(src)) continue;
    seen.add(src);
    const js = await (await fetch(new URL(src, base))).text();
    modules += gzipSync(js).length;
    for (const m of js.matchAll(/(?:\bimport\s*|\bfrom\s*)["'`]([^"'`]+\.js)["'`]/g)) {
      queue.push(new URL(m[1], new URL(src, base)).pathname);
    }
  }
  const inline = [
    ...html.matchAll(/<script(?![^>]*\ssrc=)(?![^>]*json)[^>]*>([\s\S]*?)<\/script>/g),
  ]
    .map((m) => gzipSync(m[1]).length)
    .reduce((a, b) => a + b, 0);
  const total = modules + inline;
  const ok = total < BUDGET;
  failed ||= !ok;
  console.log(
    `${ok ? 'ok  ' : 'OVER'} ${route}: ${(total / 1024).toFixed(1)} KB gz ` +
      `(${seen.size} module files ${(modules / 1024).toFixed(1)} KB, inline ${(inline / 1024).toFixed(1)} KB)`,
  );
}
process.exit(failed ? 1 : 0);
