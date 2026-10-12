# Lighthouse log

Recorded with `node scripts/lighthouse.mjs "<label>" [routes…]` against the production
build (`npm run build`, served by `astro preview`) on the developer machine — local
loopback, Lighthouse's simulated throttling. Not a field measurement and not a
deployed-site measurement.

Targets (PLAN.md §6): Performance ≥ 90 mobile, LCP < 2.5 s (simulated 4G), CLS < 0.05,
JS < 40 KB gz on home/product.

### Phase 0 baseline (empty shell) — 2026-10-12

| Route | Device  | Perf                                  | A11y | Best practices | SEO | LCP   | CLS | Transfer             |
| ----- | ------- | ------------------------------------- | ---- | -------------- | --- | ----- | --- | -------------------- |
| /     | mobile  | 100                                   | 100  | 96             | 50  | 0.9 s | 0   | Total size was 6 KiB |
| /     | desktop | n/a (speed-index: SPEEDINDEX_OF_ZERO) | 100  | 96             | 50  | 0.2 s | 0   | Total size was 6 KiB |

Notes on the baseline:

- The page is the Phase 0 `noindex` shell, so SEO 50 is expected (robots blocked, no meta description).
- Desktop performance is unscored because Speed Index cannot be computed for a text-only page that paints in 0.2 s. FCP/LCP/TBT/CLS individually all scored 100.
- Best practices 96: the failing audit was not investigated. A missing favicon is the likely cause, and the favicon arrives with the logo in Phase 1.

**Bundle baseline:** `/` ships **0 KB of JavaScript** (HTML 0.6 KB, CSS 9.7 KB raw). `dist/_astro/client.*.js`
(216 KB raw, 67 KB gz) is the React island runtime. It is emitted but not loaded until a page uses a `client:*` island.
