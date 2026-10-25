# Build checklist

Legend: ✅ done and verified · ⚠️ partial · ❌ blocked · ⏭️ deferred · ⬜ not started

## Phase 0: Project setup and foundations ✅ (approved)

- ✅ Git repo, `.gitignore`, `.editorconfig`, `.nvmrc` (22)
- ✅ Astro 7 + TS strictest + React 19 + Tailwind 4 + ESLint + Prettier + Vitest + Playwright
- ✅ Originals copied to `assets/reference/` (`images/` untouched)
- ✅ `scripts/optimise-images.mjs`: AVIF/WebP at 480/768/1200/1600 + native, `src/data/images.json`
- ⚠️ Interim logo crop + pack-shot crop: done and documented, but a crop rather than a true cut-out (needs pro pack shots)
- ✅ `.env.example`, `README.md`, `CHECKLIST.md`, `docs/BUSINESS_INFO_REQUIRED.md`, `docs/ASSET_MANIFEST.md`
- ⚠️ Supabase: running as a **local** stack (Docker). Migrations are applied and types generated. The cloud project is still not connected because the `.env` values are empty
- ✅ Baseline Lighthouse + bundle size recorded (`docs/LIGHTHOUSE.md`)

## Phase 1: Brand foundation and homepage ✅

- ✅ Tokens (`src/styles/tokens.css`), contrast-tested (21 pairs). Self-hosted subsetted fonts, two preloaded
- ✅ BaseLayout: skip link, SEO head (title, description, canonical, OG/Twitter), Organization JSON-LD (verified fields only)
- ✅ Announcement strip (dismissible, no CLS), sticky header, accessible `<dialog>` drawer (focus trap, Esc, focus return), footer
- ✅ Homepage sections 1–4, 7, 8, 12, 13 live. 5 (categories) and 6 (featured, honest "not yet on sale" state) are wired to the DB in Phase 2. 9 (recipes) is data-driven and hidden until one is published. ⏭️ 10 (reviews) needs the reviews table → Phase 2. ⏭️ 11 (WhatsApp banner) needs a number → Phase 4
- ✅ Our Story, Contact (→ `submit_enquiry`, rate-limited, works without JS), policy templates with draft banner + noindex, recipe page
- ✅ Custom 404 (real 404 status, search, key links)
- ✅ Hindi lines in Noto Sans Devanagari (hero caption, featured, Our Story)
- ✅ Migration `0002_content`: settings, enquiries, newsletter, policy pages, recipes. 22 SQL assertions
- ✅ E2E: overflow at 360/390/768/1024/1440, CTA in first viewport, LCP = hero AVIF, CLS < 0.05, keyboard reach, axe (0 serious), forms
- ✅ Lighthouse mobile LCP ≤ 2.2 s on every page once measured with production-like compression (Phase 2 re-run). The earlier 2.5 s for Our Story was an artefact of uncompressed preview HTML

## Phase 2: Catalogue ✅

- ✅ Migration `0003_catalog`: brands, categories, products, variants, images, inventory, `variant_availability` (derived, capped), `search_catalog`/`category_cards` RPCs, reviews, RLS, trigram index. The DB enforces **published ⇒ data_verified**. 30 SQL assertions
- ✅ `seed.sql` labelled DEV SEED — NOT LIVE: Bhoramdev 1 kg/5 kg (draft, placeholder ₹100/₹500, GST 0), Sooji/Maida/Poha drafts with no prices
- ✅ `/shop`: search, category, price range, in-stock, sort, pagination (12/page), all in the URL; works without JS; empty/error states; search pages noindex
- ✅ `/category/[slug]` (+ inactive → "coming soon", noindex)
- ✅ `/product/[slug]`: keyboard gallery, variant radios, qty stepper (min/max), stock, Add to bag (cart store), Buy now → /checkout (Phase 3), details only if supplied, related products, Product + Breadcrumb JSON-LD matching visible data
- ✅ Header search with debounced suggestions (≤5), combobox keyboard support
- ✅ Homepage: category grid (live counts) + featured product wired to DB; approved-reviews section (hidden until real reviews)
- ✅ Local preview mode `CATALOG_PREVIEW=unverified` (localhost only) shows DEV SEED drafts, clearly labelled and not purchasable
- ✅ JS: product page ≈ 9 KB raw / ~4 KB gz (budget 40 KB). Storefront uses vanilla custom elements; React is reserved for checkout and admin
- ✅ Lighthouse mobile (compressed): Perf 99–100, LCP 1.7–2.2 s, A11y/BP/SEO 100 on catalogue pages

## Phase 3: Cart, checkout, payments, orders ✅ (Razorpay itself not tested: no keys)

- ✅ Cart store (ids + qty only), cart drawer (lazy-loaded) and `/cart`: qty, pack-size switch, remove, coupon, PIN estimate, GST line. All totals come from `quote_cart()`
- ✅ Migration `0004_commerce`: profiles, addresses, shipping zones, coupons (+ redemptions), orders, items, events, payments, webhook ledger, lookup throttle; `quote_cart`, `create_order`, stock reserve/release, `mark_order_paid`, webhook processor, expiry (pg_cron), token/contact lookups. 67 SQL assertions
- ✅ GST: tax-inclusive back-calculation per line after discount; CGST+SGST vs IGST once `tax.business_state` is set (to confirm with the CA)
- ✅ `/checkout` (React + RHF + Zod): contact, address (ISO states, PIN, mobile), billing, notes, payment method, server summary, coupon
- ✅ Edge Functions `create-order`, `verify-payment`, `razorpay-webhook` (Deno, HMAC, idempotent). 13-step Deno integration test with a Razorpay **test double**
- ✅ No-credentials mode: online payment refused and clearly labelled; COD path works when enabled
- ✅ `/order-confirmation/[ref]` (token-gated, polls while confirming), `/track-order` (ref + email/phone, rate-limited)
- ✅ Accounts: sign up, sign in/out, password reset via email (PKCE), profile, order history (RLS-isolated)
- ⏭️ Invoice PDF deferred until legal entity + GSTIN are known
- ❌ Not tested: a real Razorpay test-mode payment, real webhook delivery, live payments (no keys)

## Phase 4: WhatsApp ✅ (demo number: preview mode)

- ✅ `src/lib/whatsapp.ts`: phone normalisation (Indian mobiles; other countries only with +), link builder, whitelisted templates, 1,000-char guard. 20 unit tests incl. spaces, `&`, `#`, newlines, Hindi round-trip
- ✅ Settings migration `0005`: templates + `demo` flag; placeholder number `+91 90000 00000` (owner's request)
- ✅ Floating button (labelled, safe-area aware, hidden on /cart and /checkout, keeps the footer's last line clear); homepage banner (§3.7 #11); contact-page option
- ✅ Product enquiry follows the selected pack size, no price or stock text; bag enquiry lists items + "not a confirmed order"; order enquiry has reference + status only
- ✅ `whatsapp_click` → `dataLayer` with context
- ✅ Demo mode: clicks show the exact message instead of chatting with a placeholder number. Going live = set the real number and `demo=false` (docs/WHATSAPP.md)
- ✅ Fallback: no valid number → every WhatsApp element disappears; the contact form remains (E2E, isolated serial project)
- ❌ Not tested: opening a real WhatsApp chat (no real number, by design)

## Phase 5: Admin ✅

- ✅ Migration `0006_admin`: `audit_logs` + trigger (actor, before/after) on all managed tables; `require_staff/require_admin`; fulfilment, cancel, record-refund, COD mark-paid (reason ≥ 5 chars), notes RPCs; `admin_dashboard`, `admin_report` (documented definitions); atomic `admin_save_product` (stock ≥ reserved); storage buckets with admin-only writes; ordered rows can't be deleted. SQL tests: 167 assertions on throwaway Postgres + local Supabase
- ✅ `/admin` React SPA (React Router, TanStack Query, RHF + Zod): sign-in only (no sign-up), staff vs admin gating in UI **and** database
- ✅ Products (variants, verified-before-publish, SEO preview, images with required alt), categories, coupons, delivery zones, orders (search/filter, fulfilment timeline, tracking ref), enquiries, review moderation, site content & settings, policy pages (blocks publishing with `[To be confirmed]`), recipes, audit log
- ✅ Dashboard + reports: single-series column charts with hover tooltip and table view, CSV export with formula-injection guard
- ✅ `scripts/grant-admin.mjs` (grant/revoke/create; never prints passwords); docs/ADMIN.md
- ✅ E2E (`phase5-admin.serial.spec.ts`, 10 tests): access control (anon/customer/staff/wrong password); create → verify → publish → storefront → price edit (+ audit row); COD order → full fulfilment → cash received → customer tracking; admin coupon in bag; announcement edit on site; enquiry → replied; review approval shows on product; reports chart/table/CSV; axe (no serious/critical) on login + 5 admin pages; no page overflow at 390px
- ✅ Fixed while testing: login brand contrast (gold → deep gold on white), invalid ARIA on chart bars, mobile grid blow-out from wide tables (tables now scroll in labelled regions)
- ⚠️ Admin first load ≈ 150 KB JS gz (React Router + Query + Supabase); storefront pages unchanged (0–2 KB entry JS)
- ❌ Not tested: real Razorpay refunds (refunds are recorded only); image upload to cloud storage (tested locally only, no cloud project); Lighthouse on admin (not a target)

## Phase 6: Launch readiness ✅ (code complete; not deployed)

- ✅ SEO: canonicals + OG images (product pack shot, recipe image), `/sitemap.xml` (published + verified only, private paths excluded), `/robots.txt`, JSON-LD Organization / WebSite (SearchAction) / Product / BreadcrumbList / Recipe; no `aggregateRating` without approved reviews. Indexing opt-in via `SITE_INDEXABLE=true`; everything else sends `X-Robots-Tag: noindex`
- ✅ Analytics: GA4 + Meta Pixel behind a decline-by-default consent banner (only rendered when IDs are set; "Cookie preferences" in the footer). Events: product_view, add_to_cart, remove_from_cart, begin_checkout, purchase (only when paid, once per order), search, whatsapp_click, newsletter_signup. Search Console verification meta
- ✅ Accessibility: axe on 11 public routes × 2 viewports (+ earlier phases' routes, admin); keyboard journeys automated (variant arrows, add to bag, cart drawer focus trap + return, checkout error focus). Fixed: drawer returned focus to the bag icon instead of the opener; "Place order" was disabled (unfocusable, unexplained) until details were complete; error banner stole focus from the first invalid field
- ❌ Manual VoiceOver pass: not done (needs a person with a screen reader)
- ✅ Performance: Lighthouse mobile 98–99 / desktop 100 on home, shop, product, category, story; LCP ≤ 2.3 s mobile, CLS 0; JS 6–8 KB gz (budget 40 KB) incl. consent banner. `npm run budget:js`
- ✅ Security: CSP with per-page script hashes (no unsafe-inline/eval for scripts; Zod made jitless), HSTS, nosniff, frame-ancestors none, Referrer- and Permissions-Policy, COOP; rate limits on enquiry / newsletter / create-order / order lookup — all four now SQL-tested (169 assertions); `npm run scan:secrets` on the client bundle (verified it catches a planted key)
- ✅ Motion audit: hover zoom 400 → 240 ms and off under reduced motion; consent banner slide-in (240 ms drawer curve, instant under reduced motion); everything else already within rules
- ✅ No console errors or CSP violations on public pages (E2E); link crawler finds no broken internal links
- ✅ Docs: docs/DEPLOYMENT.md (new), README, `.env.example`, BUSINESS_INFO statuses, LIGHTHOUSE before/after
- ❌ Not done (needs accounts/keys): production deployment, cloud Supabase, Razorpay test/live payment + real webhook delivery, real GA4/Pixel data, SMTP email delivery

## Feature: images in product descriptions ✅

- ✅ Migration `0007`: `products.description_blocks` (jsonb, default `[]`), CHECK `products_description_blocks_valid` (types, keys, text ≤ 3000, alt 5–200, caption ≤ 200, int sizes, layout, ≤ 20 blocks / ≤ 8 images, paths only `products/<id>/description/<uuid>.webp|.jpg`), backfill from `description`, `admin_save_product` saves blocks (friendly error; absent key keeps blocks), admin storage SELECT policy (list/delete). RLS unchanged; changes audited with before/after
- ✅ Zod schema shared by the admin form and the storefront loader (`src/lib/catalog/description-blocks.ts`); `description` kept in step with the blocks' plain text
- ✅ Admin block editor: add text/image, move up/down (focus kept), remove with confirmation, live markdown preview, in-browser resize → WebP 0.82 (≤ 1600 px), upload progress + inline errors, alt required inline, full/inset, page preview, orphan clean-up (on save, on leave, "Unused images" panel)
- ✅ Product page: blocks in order under "About this product", safe markdown (HTML and script bodies dropped), lazy images with width/height, figcaption, inset floats on desktop / full on phones; fallback to old `description`; never used for JSON-LD or the share image. CSP unchanged (img-src already allows Supabase)
- ✅ Tests: 17 unit, 41 SQL (209 total), 4 Playwright (order, alt, sizes, CLS < 0.05, no overflow at 360 px, storage clean-up). Lighthouse on a product page with 2 description images: mobile 98 / desktop 100, CLS 0
- ❌ Not tested: Safari's WebP encoding (falls back to JPEG by design; only Chromium was run); uploads against cloud Supabase storage

## Feature: order-count badges ✅

- ✅ Migration `0008`: `is_open(orders)` — the single definition of an open order (confirmed + not delivered/returned + not refunded), used by the badge and the admin Open tab (PostgREST computed field); partial index `orders_open_idx` (verified used for count and list); `my_order_count()` (own orders, explicit user_id; anon denied); `admin_order_counts()` → { open, total } (require_staff; customers/anon denied)
- ✅ Shared formatter `src/lib/count-badge.ts` (0 → none, 999 → "999", 1000 → "999+"); pill in `src/styles/count-badge.css` (--green-700, white, 12 px tabular, fully rounded, no animation, forced-colors border); links carry `aria-label` "Orders, 9 orders" / "Orders, 9 open orders"; pill is aria-hidden and not focusable
- ✅ Customer: account nav + new Orders tile on /account (SSR, no-store). Fixed: /account/orders and order detail now filter by the signed-in user explicitly (RLS alone let staff see everyone's orders there); /account/orders pages beyond 50 so the badge always equals the list
- ✅ Admin/staff: sidebar (also the mobile menu), Dashboard "Open orders" tile (replaces "To fulfil", which used a narrower rule) + Recent orders link, Orders page Open/All tabs and "N total · N open" heading. TanStack Query: 60 s refetch, refetch on focus, invalidated by every order change; hidden on error
- ✅ Tests: 8 unit, 13 SQL (222 total), 6 Playwright (customer 0 / 3 orders, admin live decrease without reload, Open tab match, staff, hidden on error, 360 px, axe)
- ⚠️ The 60-second refetch is configured, not timed in a test. The site header has no account menu listing Orders (it's a single link), and public pages stay session-free, so no badge there

## Pre-launch ✅

- ✅ WhatsApp live: `+91 94241 30839` (wa.me `919424130839`), demo off (migration 0009); E2E checks product + bag links incl. Hindi encoding
- ✅ Production = migrations only (brands/categories moved into 0009, no products/prices/stock); seed.sql local-only; dev-seed labels and catalogue preview compile out of production builds (`import.meta.env.DEV`)
- ✅ `npm start` (`node dist/server/entry.mjs`, HOST/PORT); `.env.example` PRODUCTION section; docs/HOSTINGER.md
