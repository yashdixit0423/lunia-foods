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

### Phase 1 (homepage, story, contact, policy) — 2026-10-12

| Route             | Device  | Perf | A11y | Best practices | SEO | LCP   | CLS | Transfer               |
| ----------------- | ------- | ---- | ---- | -------------- | --- | ----- | --- | ---------------------- |
| /                 | mobile  | 96   | 100  | 96             | 100 | 2.6 s | 0   | Total size was 346 KiB |
| /                 | desktop | 100  | 100  | 96             | 100 | 0.6 s | 0   | Total size was 366 KiB |
| /our-story        | mobile  | 98   | 100  | 100            | 100 | 2.3 s | 0   | Total size was 251 KiB |
| /our-story        | desktop | 100  | 100  | 100            | 100 | 0.5 s | 0   | Total size was 251 KiB |
| /contact          | mobile  | 99   | 100  | 100            | 100 | 1.9 s | 0   | Total size was 133 KiB |
| /contact          | desktop | 100  | 100  | 100            | 100 | 0.4 s | 0   | Total size was 133 KiB |
| /policies/privacy | mobile  | 100  | 100  | 100            | 66  | 1.7 s | 0   | Total size was 128 KiB |
| /policies/privacy | desktop | 100  | 100  | 100            | 66  | 0.4 s | 0   | Total size was 128 KiB |

### Phase 1 after fixes (inline CSS, decor as CSS bg, one Devanagari weight) — 2026-10-12

| Route      | Device  | Perf | A11y | Best practices | SEO | LCP   | CLS | Transfer               |
| ---------- | ------- | ---- | ---- | -------------- | --- | ----- | --- | ---------------------- |
| /          | mobile  | 97   | 100  | 100            | 100 | 2.4 s | 0   | Total size was 345 KiB |
| /          | desktop | 100  | 100  | 100            | 100 | 0.5 s | 0   | Total size was 365 KiB |
| /our-story | mobile  | 97   | 100  | 100            | 100 | 2.5 s | 0   | Total size was 254 KiB |
| /our-story | desktop | 100  | 100  | 100            | 100 | 0.5 s | 0   | Total size was 254 KiB |

### Phase 1 final — 2026-10-12

| Route             | Device  | Perf | A11y | Best practices | SEO | LCP   | CLS | Transfer               |
| ----------------- | ------- | ---- | ---- | -------------- | --- | ----- | --- | ---------------------- |
| /                 | mobile  | 97   | 100  | 100            | 100 | 2.4 s | 0   | Total size was 345 KiB |
| /                 | desktop | 100  | 100  | 100            | 100 | 0.5 s | 0   | Total size was 365 KiB |
| /our-story        | mobile  | 97   | 100  | 100            | 100 | 2.5 s | 0   | Total size was 254 KiB |
| /our-story        | desktop | 100  | 100  | 100            | 100 | 0.5 s | 0   | Total size was 254 KiB |
| /contact          | mobile  | 99   | 100  | 100            | 100 | 1.9 s | 0   | Total size was 132 KiB |
| /contact          | desktop | 100  | 100  | 100            | 100 | 0.4 s | 0   | Total size was 132 KiB |
| /policies/privacy | mobile  | 100  | 100  | 100            | 66  | 1.6 s | 0   | Total size was 128 KiB |
| /policies/privacy | desktop | 100  | 100  | 100            | 66  | 0.4 s | 0   | Total size was 128 KiB |
