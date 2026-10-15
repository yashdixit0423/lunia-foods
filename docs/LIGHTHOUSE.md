# Lighthouse log

Recorded with `node scripts/lighthouse.mjs "<label>" [routes…]` against the production
build (`npm run build`, served by `astro preview`) on the developer machine — local
loopback, Lighthouse's simulated throttling. From "Phase 2 (compressed)" onwards, runs go through
`scripts/gzip-proxy.mjs`: `astro preview` sends uncompressed HTML (~74 KB vs ~15 KB gzipped) while
every production host compresses, so earlier rows are pessimistic. Not a field measurement and not a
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

### Phase 2 (catalogue; E2E fixture product) — 2026-10-12

| Route                    | Device  | Perf | A11y | Best practices | SEO | LCP   | CLS | Transfer               |
| ------------------------ | ------- | ---- | ---- | -------------- | --- | ----- | --- | ---------------------- |
| /shop                    | mobile  | 97   | 99   | 100            | 100 | 2.6 s | 0   | Total size was 283 KiB |
| /shop                    | desktop | 100  | 99   | 100            | 100 | 0.5 s | 0   | Total size was 252 KiB |
| /product/e2e-test-atta   | mobile  | 89   | 100  | 100            | 100 | 3.7 s | 0   | Total size was 468 KiB |
| /product/e2e-test-atta   | desktop | 100  | 100  | 100            | 100 | 0.6 s | 0   | Total size was 463 KiB |
| /category/e2e-test-flour | mobile  | 97   | 98   | 100            | 100 | 2.5 s | 0   | Total size was 279 KiB |
| /category/e2e-test-flour | desktop | 100  | 98   | 100            | 100 | 0.5 s | 0   | Total size was 248 KiB |
| /                        | mobile  | 95   | 100  | 100            | 100 | 2.7 s | 0   | Total size was 417 KiB |
| /                        | desktop | 100  | 100  | 100            | 100 | 0.5 s | 0   | Total size was 436 KiB |

### Phase 2 after fixes (thumb srcset, no Devanagari font for ₹, heading order) — 2026-10-12

| Route                    | Device  | Perf | A11y | Best practices | SEO | LCP   | CLS | Transfer               |
| ------------------------ | ------- | ---- | ---- | -------------- | --- | ----- | --- | ---------------------- |
| /product/e2e-test-atta   | mobile  | 98   | 100  | 100            | 100 | 2.3 s | 0   | Total size was 332 KiB |
| /product/e2e-test-atta   | desktop | 100  | 100  | 100            | 100 | 0.5 s | 0   | Total size was 326 KiB |
| /shop                    | mobile  | 98   | 100  | 100            | 100 | 2.3 s | 0   | Total size was 230 KiB |
| /shop                    | desktop | 100  | 100  | 100            | 100 | 0.5 s | 0   | Total size was 199 KiB |
| /category/e2e-test-flour | mobile  | 99   | 100  | 100            | 100 | 2.2 s | 0   | Total size was 226 KiB |
| /category/e2e-test-flour | desktop | 100  | 100  | 100            | 100 | 0.5 s | 0   | Total size was 195 KiB |
| /                        | mobile  | 95   | 100  | 100            | 100 | 2.7 s | 0   | Total size was 417 KiB |
| /                        | desktop | 100  | 100  | 100            | 100 | 0.5 s | 0   | Total size was 436 KiB |

### Phase 2 (compressed) — 2026-10-12

| Route                    | Device  | Perf | A11y | Best practices | SEO | LCP   | CLS | Transfer               |
| ------------------------ | ------- | ---- | ---- | -------------- | --- | ----- | --- | ---------------------- |
| /                        | mobile  | 99   | 100  | 100            | 100 | 2.0 s | 0   | Total size was 352 KiB |
| /                        | desktop | 100  | 100  | 100            | 100 | 0.5 s | 0   | Total size was 372 KiB |
| /our-story               | mobile  | 99   | 100  | 100            | 100 | 2.2 s | 0   | Total size was 218 KiB |
| /our-story               | desktop | 100  | 100  | 100            | 100 | 0.5 s | 0   | Total size was 218 KiB |
| /shop                    | mobile  | 99   | 100  | 100            | 100 | 2.0 s | 0   | Total size was 183 KiB |
| /shop                    | desktop | 100  | 100  | 100            | 100 | 0.4 s | 0   | Total size was 152 KiB |
| /product/e2e-test-atta   | mobile  | 99   | 100  | 100            | 100 | 2.0 s | 0   | Total size was 275 KiB |
| /product/e2e-test-atta   | desktop | 100  | 100  | 100            | 100 | 0.5 s | 0   | Total size was 270 KiB |
| /category/e2e-test-flour | mobile  | 99   | 100  | 100            | 100 | 2.0 s | 0   | Total size was 182 KiB |
| /category/e2e-test-flour | desktop | 100  | 100  | 100            | 100 | 0.4 s | 0   | Total size was 151 KiB |
| /contact                 | mobile  | 100  | 100  | 100            | 100 | 1.7 s | 0   | Total size was 100 KiB |
| /contact                 | desktop | 100  | 100  | 100            | 100 | 0.4 s | 0   | Total size was 100 KiB |

### Phase 3 (compressed; cart/checkout render client-side from an empty Lighthouse cart) — 2026-10-12

| Route                  | Device  | Perf | A11y | Best practices | SEO | LCP   | CLS   | Transfer               |
| ---------------------- | ------- | ---- | ---- | -------------- | --- | ----- | ----- | ---------------------- |
| /cart                  | mobile  | 98   | 100  | 100            | 66  | 1.7 s | 0.086 | Total size was 107 KiB |
| /cart                  | desktop | 100  | 100  | 100            | 66  | 0.4 s | 0.041 | Total size was 107 KiB |
| /checkout              | mobile  | 98   | 100  | 100            | 66  | 1.6 s | 0.089 | Total size was 197 KiB |
| /checkout              | desktop | 100  | 100  | 100            | 66  | 0.4 s | 0.043 | Total size was 197 KiB |
| /track-order           | mobile  | 100  | 100  | 100            | 66  | 1.5 s | 0     | Total size was 100 KiB |
| /track-order           | desktop | 100  | 100  | 100            | 66  | 0.4 s | 0     | Total size was 100 KiB |
| /account/sign-in       | mobile  | 100  | 100  | 100            | 66  | 1.6 s | 0     | Total size was 100 KiB |
| /account/sign-in       | desktop | 100  | 100  | 100            | 66  | 0.4 s | 0     | Total size was 100 KiB |
| /product/e2e-test-atta | mobile  | 99   | 100  | 100            | 100 | 2.0 s | 0     | Total size was 277 KiB |
| /product/e2e-test-atta | desktop | 100  | 100  | 100            | 100 | 0.5 s | 0     | Total size was 272 KiB |
| /                      | mobile  | 98   | 100  | 100            | 100 | 2.3 s | 0     | Total size was 354 KiB |
| /                      | desktop | 100  | 100  | 100            | 100 | 0.5 s | 0     | Total size was 373 KiB |

### Phase 3 after CLS fix (reserved space for client-rendered cart/checkout) — 2026-10-12

| Route     | Device  | Perf | A11y | Best practices | SEO | LCP   | CLS | Transfer               |
| --------- | ------- | ---- | ---- | -------------- | --- | ----- | --- | ---------------------- |
| /cart     | mobile  | 100  | 100  | 100            | 66  | 1.6 s | 0   | Total size was 107 KiB |
| /cart     | desktop | 100  | 100  | 100            | 66  | 0.4 s | 0   | Total size was 107 KiB |
| /checkout | mobile  | 100  | 100  | 100            | 66  | 1.6 s | 0   | Total size was 197 KiB |
| /checkout | desktop | 100  | 100  | 100            | 66  | 0.4 s | 0   | Total size was 197 KiB |

### Phase 4 (WhatsApp demo mode on) — 2026-10-12

| Route                  | Device  | Perf | A11y | Best practices | SEO | LCP   | CLS | Transfer               |
| ---------------------- | ------- | ---- | ---- | -------------- | --- | ----- | --- | ---------------------- |
| /                      | mobile  | 99   | 100  | 100            | 92  | 2.0 s | 0   | Total size was 355 KiB |
| /                      | desktop | 100  | 100  | 100            | 92  | 0.5 s | 0   | Total size was 375 KiB |
| /product/e2e-test-atta | mobile  | 98   | 100  | 100            | 92  | 2.4 s | 0   | Total size was 279 KiB |
| /product/e2e-test-atta | desktop | 100  | 100  | 100            | 92  | 0.5 s | 0   | Total size was 274 KiB |
| /contact               | mobile  | 100  | 100  | 100            | 92  | 1.6 s | 0   | Total size was 103 KiB |
| /contact               | desktop | 100  | 100  | 100            | 92  | 0.4 s | 0   | Total size was 103 KiB |

### Phase 4 final (WhatsApp demo mode) — 2026-10-12

| Route                  | Device  | Perf | A11y | Best practices | SEO | LCP   | CLS | Transfer               |
| ---------------------- | ------- | ---- | ---- | -------------- | --- | ----- | --- | ---------------------- |
| /                      | mobile  | 98   | 100  | 100            | 100 | 2.3 s | 0   | Total size was 355 KiB |
| /                      | desktop | 100  | 100  | 100            | 100 | 0.5 s | 0   | Total size was 375 KiB |
| /product/e2e-test-atta | mobile  | 98   | 100  | 100            | 100 | 2.3 s | 0   | Total size was 279 KiB |
| /product/e2e-test-atta | desktop | 100  | 100  | 100            | 100 | 0.4 s | 0   | Total size was 274 KiB |
| /contact               | mobile  | 100  | 100  | 100            | 100 | 1.5 s | 0   | Total size was 103 KiB |
| /contact               | desktop | 100  | 100  | 100            | 100 | 0.4 s | 0   | Total size was 103 KiB |

### Phase 6 (CSP + security headers + SEO; no analytics IDs) — 2026-10-12

| Route                    | Device  | Perf | A11y | Best practices | SEO | LCP   | CLS | Transfer               |
| ------------------------ | ------- | ---- | ---- | -------------- | --- | ----- | --- | ---------------------- |
| /                        | mobile  | 98   | 100  | 100            | 100 | 2.3 s | 0   | Total size was 262 KiB |
| /                        | desktop | 100  | 100  | 100            | 100 | 0.5 s | 0   | Total size was 282 KiB |
| /shop                    | mobile  | 99   | 100  | 100            | 100 | 2.1 s | 0   | Total size was 190 KiB |
| /shop                    | desktop | 100  | 100  | 100            | 100 | 0.4 s | 0   | Total size was 159 KiB |
| /product/e2e-test-atta   | mobile  | 99   | 100  | 100            | 100 | 2.2 s | 0   | Total size was 252 KiB |
| /product/e2e-test-atta   | desktop | 100  | 100  | 100            | 100 | 0.5 s | 0   | Total size was 278 KiB |
| /category/e2e-test-flour | mobile  | 99   | 100  | 100            | 100 | 2.1 s | 0   | Total size was 189 KiB |
| /category/e2e-test-flour | desktop | 100  | 100  | 100            | 100 | 0.4 s | 0   | Total size was 158 KiB |
| /our-story               | mobile  | 98   | 100  | 100            | 100 | 2.3 s | 0   | Total size was 225 KiB |
| /our-story               | desktop | 100  | 100  | 100            | 100 | 0.5 s | 0   | Total size was 225 KiB |

### Phase 6 with analytics IDs set (consent banner shown, nothing loaded) — 2026-10-12

| Route                  | Device  | Perf | A11y | Best practices | SEO | LCP   | CLS | Transfer               |
| ---------------------- | ------- | ---- | ---- | -------------- | --- | ----- | --- | ---------------------- |
| /                      | mobile  | 97   | 100  | 100            | 100 | 2.4 s | 0   | Total size was 264 KiB |
| /                      | desktop | 100  | 100  | 100            | 100 | 0.5 s | 0   | Total size was 283 KiB |
| /product/e2e-test-atta | mobile  | 98   | 100  | 100            | 100 | 2.3 s | 0   | Total size was 254 KiB |
| /product/e2e-test-atta | desktop | 100  | 100  | 100            | 100 | 0.5 s | 0   | Total size was 279 KiB |

**Phase 6 notes.** Measured with `SITE_INDEXABLE=true` (production behaviour). Without it, every response sends
`X-Robots-Tag: noindex`, which Lighthouse correctly scores as an SEO failure. Before (Phase 4 final) → after
(Phase 6) on mobile: `/` 98 → 98, LCP 2.3 s → 2.3 s; product 98 → 99, LCP 2.3 s → 2.2 s; CLS 0 throughout. The
CSP, security headers, consent banner and analytics events cost nothing measurable. `/shop`, the category
page and `/our-story` were measured for the first time in Phase 6 (98–99 mobile, 100 desktop).
JS budget (`npm run budget:js`): home 6.2 KB, product 7.4 KB, shop 5.9 KB gz without analytics IDs; +0.9 KB
with IDs set (consent banner + loader; vendor scripts load only after consent). Budget < 40 KB.

### Description blocks: product page with 2 description images (inset + full) — 2026-10-15

| Route                  | Device  | Perf | A11y | Best practices | SEO | LCP   | CLS | Transfer               |
| ---------------------- | ------- | ---- | ---- | -------------- | --- | ----- | --- | ---------------------- |
| /product/e2e-test-atta | mobile  | 98   | 100  | 100            | 100 | 2.3 s | 0   | Total size was 307 KiB |
| /product/e2e-test-atta | desktop | 100  | 100  | 100            | 100 | 0.6 s | 0   | Total size was 389 KiB |

**Description blocks note.** Measured with two lazy description images (900×1200 inset, 54 KB; 1600×1000
full, 82 KB; photo-like WebP). Versus Phase 6 on the same product: mobile 99 → 98, LCP 2.2 → 2.3 s, CLS
0 → 0. Desktop transfer rises (278 → 389 KiB) because the tall desktop viewport brings the lazy images into
range; mobile transfer is 307 KiB.
