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

## Phase 6: Launch readiness ⬜
