# Lunia Foods — E-commerce Website Implementation Plan

**Project folder:** `atta project/`
**Prepared:** 12 October 2026
**Status:** Plan for review — no application code written yet

---

## 0. Executive summary

We will build a production-oriented storefront and admin for **Lunia Foods** (master brand), launching with **Bhoramdev Chakki Fresh Atta** as the featured product brand, and structured so Sooji, Maida, Poha, pulses and spices can be added from the admin panel without any rebuild.

| Area | Decision |
| --- | --- |
| Framework | **Astro (latest stable) + React islands + TypeScript** — server-rendered public pages for SEO, near-zero JS by default, React only where interaction is needed |
| Styling | Tailwind CSS v4 with a Lunia design-token layer (CSS custom properties) |
| Admin | React SPA (React Router + TanStack Query) mounted at `/admin/*`, code-split, `noindex` |
| Backend | Supabase — Postgres, Auth, Storage, Edge Functions, Row Level Security |
| Payments | Razorpay (Orders API + signature verification + verified webhook), optional COD behind admin toggle |
| Hosting | Vercel (Astro adapter) or Cloudflare Pages; Supabase cloud |
| Testing | Vitest + React Testing Library, SQL/RLS tests, Playwright E2E, Lighthouse CI |

Build order follows the brief: **Phase 0 Setup → 1 Brand & homepage → 2 Catalogue → 3 Cart/checkout/payments → 4 WhatsApp → 5 Admin → 6 Launch readiness.** Every phase ends with tests and a working app, not stubs.

---

## 1. Discovery findings

### 1.1 Repository state

- The folder contains **only an `images/` directory (16 files) and a `.DS_Store`**. No `package.json`, no Git repo, no existing code → **greenfield**.
- Your Mac's Cowork VM has Node 22, npm 10, Python 3 + Pillow, Git, and npm registry access. **No Docker**, so the Supabase local stack (`supabase start`) won't run on this machine — we'll develop against a **Supabase cloud project** (free tier is fine) and run SQL/RLS tests against a disposable Postgres.

### 1.2 Reference image audit

16 files, 15 unique (`PHOTO-…47 2.jpg` and `WhatsApp …13.30.47 (1).jpeg` are byte-identical).

| # | File | What it is | Planned use |
| --- | --- | --- | --- |
| A | `WhatsApp Image … 13.30.44 (1).jpeg` | Real photo — Bhoramdev Chakki Fresh Atta **5 kg** pack on a glass table | Source for product gallery (after background clean-up); not hero |
| B | `WhatsApp Image … 13.30.47 copy.jpeg` | Real photo — Bhoramdev pack inside the facility (steel hopper behind) | Our Story / "from our facility" editorial; secondary product gallery image |
| C | `WhatsApp Image … 13.30.47.jpeg` | Real photo — **facility entrance gate: "LUNIA FOODS · JFPL KAWARDHA"** | **Our Story section** (genuine, high trust value) |
| D | `WhatsApp Image … 13.30.46 (2).jpeg` | Advert — Bhoramdev pack family (sack, 5 kg, 1 kg) in wheat field | Hero/featured-product art direction reference. ⚠️ The large sack has garbled text ("Elne Maide") → appears AI-generated; **do not use the sack as a product image** |
| E | `PHOTO-2026-10-12-13-30-47.jpg` | Advert — Bhoramdev logo lockup, "आपने कहा। हमने सुना।", flour bowl + wheat on dark wood | Editorial/brand-mood imagery; source for wheat/flour background crops |
| F | `WhatsApp Image … 13.30.44.jpeg` | Infographic — wheat kernel anatomy + "Fibre 10% / Protein 8% / Iron 6%" + health claims ("lowers cholesterol", "promotes heart health") | ❌ **Not used** until nutrition values and claims are verified (see §1.4) |
| G | `WhatsApp Image … 13.30.44 (3).jpeg` | Advert featuring two public figures holding the pack | ❌ **Excluded entirely** — implies endorsement by heads of government; legal/reputational risk |
| H | `WhatsApp Image … 13.30.44 (2).jpeg` | Lunia **sans-serif logo variant** ("Lunia® FOODS", green/yellow leaves on red label) | Logo reference only (see §1.3) |
| I | `PHOTO-…47 2.jpg` / `… 13.30.47 (1).jpeg` | Lunia **Sooji 500 g** front mockup (orange) | Future catalogue (unpublished until confirmed for sale) |
| J | `WhatsApp Image … 13.30.46.jpeg` | Lunia **Maida 500 g** front mockup (light blue) | Future catalogue |
| K | `WhatsApp Image … 13.30.45 (3).jpeg` | Lunia **Poha 1 kg** front mockup (green) | Future catalogue |
| L | `WhatsApp Image … 13.30.45 (1).jpeg` | Sooji flat dieline (front + back panels) | Data source: manufacturer details, recipe text, nutrition table (to verify) |
| M | `WhatsApp Image … 13.30.45 (2).jpeg` | Poha flat dieline | Same as L |
| N | `WhatsApp Image … 13.30.45.jpeg` | Maida flat dieline (dark blue variant) | Same as L; note colour differs from J |
| O | `WhatsApp Image … 13.30.46 (1).jpeg` | Maida front + back 3D mockups | Back-of-pack reference |

All files are JPEG, 768–2560 px. We will copy originals to `assets/reference/` (untouched, git-ignored if large) and generate optimised **AVIF + WebP** variants at 480/768/1200/1600 px into `public/images/`, with `docs/ASSET_MANIFEST.md` recording source → output → purpose.

### 1.3 Logo situation (needs your input)

- **Two different Lunia logo treatments exist:**
  1. Serif "LUNIA / — FOODS —" with green + orange/gold leaves and **™** (on Sooji/Maida/Poha packs and the gate).
  2. Sans-serif "Lunia" with **®** on a red label (image H).
- **No standalone logo file** (SVG/PNG with transparency) is in the folder.
- Plan: request the master vector logo (AI/EPS/SVG/PDF). **Interim:** a carefully masked crop of the serif lockup from the Sooji/Maida front (cleanest white background), clearly flagged in the manifest as temporary. We will **not** redraw or retype the logo.
- Confirm which treatment is the official parent-brand mark and whether it is ™ or ®.

### 1.4 Business facts printed on the packaging (to be verified before publishing)

These appear on the Sooji/Poha/Maida artwork and will be pre-filled in admin settings **as unverified drafts**, not published until you confirm:

- Manufactured & packed by **Jayanta Foods Private Limited**, Plot No. A6 & A7, Bhoramdev Industrial Area, Village Harin Chhapra, Tehsil Bodla, District Kabirdham, Chhattisgarh 491995 (gate photo shows "JFPL Kawardha" — consistent).
- FSSAI Lic. No. beginning **1052009000012…** (last digit cropped in artwork — must be confirmed).
- Feedback email **carejfpl@gmail.com**; website **luniafoods.in**.
- Pack claims: "0% Maida · 100% Atta" (Bhoramdev), "No artificial colour, flavour or preservative added" (Sooji/Poha/Maida), "Best before 4 months from packaging".
- Nutrition tables on the dielines are artwork values — **not published** until confirmed against lab reports.

### 1.5 Risks flagged early

1. **Public-figure advert (G)** — excluded from the site; recommend the business also reviews its use elsewhere.
2. **Health/nutrition claims (F)** — claims like "lowers cholesterol" are regulated under FSSAI advertising & claims regulations; the site will not show them without substantiation.
3. **AI-generated imagery (D, E, F)** — fine for mood/editorial use, but product pages must use real pack shots. Recommend a professional pack-shot session (white/transparent background) for 1 kg and 5 kg atta.
4. **No prices, GST details, shipping policy or delivery coverage supplied** — seed data will be explicitly labelled `DEV SEED — NOT LIVE PRICING` and products stay unpublished/flagged until real values are entered.

---

## 2. Architecture

### 2.1 Why Astro rather than a plain Vite SPA

The brief prefers React + Vite but requires crawlable product/category pages and Lighthouse 90+ on mobile, and explicitly allows switching to Astro. Astro gives us:

- **Server-rendered HTML for every public page** (product, category, recipe, story) — no reliance on crawlers executing JS.
- **Islands**: React ships only for interactive pieces (cart drawer, variant selector, add-to-cart, checkout, newsletter). Homepage JS budget target: **< 40 KB gzipped**.
- Vite under the hood, React components and TypeScript unchanged — matches the requested toolchain.
- Admin remains a full React SPA (React Router, TanStack Query, React Hook Form, Zod) under `/admin`, loaded only there.

**Rendering strategy:** public pages are **server-rendered on demand with CDN caching** (`s-maxage=300, stale-while-revalidate=86400`) so price/stock edits in admin appear within minutes without a rebuild. Policy pages and recipes can be prerendered. Cart, checkout, account and admin are `private, no-store`.

### 2.2 System diagram

```
Browser ──► Astro (Vercel/CF)  ── SSR public pages ──► Supabase Postgres (anon key, RLS: published rows only)
   │            └─ /admin SPA (React)  ──────────────► Supabase (user JWT, RLS: admin role)
   │
   ├─ Cart island ─► RPC quote_cart() (read-only pricing, server-calculated)
   ├─ Checkout ───► Edge Function create-order ──► Razorpay Orders API
   ├─ Razorpay modal ─► Edge Function verify-payment (signature check, no "paid" yet)
   └─ Razorpay ─────► Edge Function razorpay-webhook (HMAC verify, idempotent) ──► order = paid
```

### 2.3 Key principles

- **Money in integer paise** everywhere (DB `bigint`, TS `number` checked as integer). Formatting only at render via `Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })`.
- **One pricing engine:** a Postgres function `quote_cart(items, coupon_code, pincode)` computes line totals, discounts, shipping and GST. Used for the cart preview *and* inside `create-order`. Client totals are never trusted.
- **Secrets server-side only:** Razorpay key secret, webhook secret and Supabase service-role key live only in Edge Function secrets. Frontend gets the anon key and Razorpay *key id* only.
- **RLS on every exposed table**; admin rights from a `user_roles` table checked via a `is_admin()` security-definer function — never from client claims.

### 2.4 Folder structure

```
atta project/
├── PLAN.md                     ← this file
├── README.md  .env.example  CHECKLIST.md
├── assets/reference/           ← original images (unchanged)
├── docs/                       ← ASSET_MANIFEST.md, BUSINESS_INFO_REQUIRED.md, DEPLOYMENT.md, LIGHTHOUSE.md
├── scripts/                    ← optimise-images.mjs, seed helpers
├── public/  images/ fonts/ icons/ robots.txt (generated)
├── src/
│   ├── components/  layout/ navigation/ products/ cart/ checkout/ whatsapp/ forms/ ui/ home/
│   ├── layouts/     BaseLayout.astro, AdminShell.astro
│   ├── pages/       index, shop, category/[slug], product/[slug], our-story, recipes/[slug],
│   │                contact, cart, checkout, order-confirmation/[ref], account/*, track-order,
│   │                policy pages, admin/[...path], 404, sitemap.xml.ts, robots.txt.ts
│   ├── admin/       React SPA: routes/, components/, hooks/
│   ├── features/    auth/ catalog/ cart/ orders/ payments/ coupons/ enquiries/
│   ├── lib/         supabase/ payments/ analytics/ seo/ validation/ money.ts whatsapp.ts
│   ├── styles/      tokens.css, global.css
│   └── types/       database.ts (generated from Supabase)
├── supabase/
│   ├── migrations/  0001_core.sql … (tables, RLS, functions)
│   ├── functions/   create-order/ verify-payment/ razorpay-webhook/ order-lookup/
│   ├── tests/       rls.test.sql, pricing.test.sql
│   └── seed.sql     clearly labelled dev seed
└── tests/  unit/ integration/ e2e/
```

---

## 3. Design system

### 3.1 Direction

Warm, editorial, unhurried — closer to a heritage food house than a grocery app. Large ivory fields, confident serif headlines, real product photography, gold used like a thread rather than a paint bucket. The packaging already establishes a visual language (rural line-art farmhouse, wheat sprigs, gold rules, rolling-pin banners); the site borrows the **line-art and gold-rule motifs** as restrained ornaments, never cartoon wheat.

### 3.2 Tokens (`src/styles/tokens.css`)

| Token | Value | Use |
| --- | --- | --- |
| `--green-700` | `#214F32` | Primary buttons, links, selected states, trust accents |
| `--green-900` | `#173A26` | Footer, WhatsApp banner, hover on primary |
| `--ivory` | `#F8F3E8` | Page background |
| `--cream` | `#EFE5D1` | Alternate section background, product image wells |
| `--gold` | `#C9A451` | Hairline dividers, eyebrow ornaments, small highlights (never body text on ivory — fails contrast) |
| `--brown` | `#553522` | Bhoramdev featured section accents (matches pack) |
| `--ink` | `#292820` | Body text |
| `--muted` | `#716E63` | Secondary text (≥ 4.5:1 on ivory — verify) |
| `--line` | `#E3D9C7` | Borders |
| `--white` | `#FFFFFF` | Cards, inputs |

Radii: 2 px (inputs), 4 px (buttons/cards) — deliberately low; no pill-shaped everything. Shadows: one soft elevation for drawers/modals only.

### 3.3 Typography

- **DM Serif Display** (400 only) — headlines.
- **Inter** variable (400/500/600) — body, nav, prices, forms, buttons. `font-variant-numeric: tabular-nums` on prices.
- **Noto Sans Devanagari** (400/600, subset) — Hindi lines such as "भोरमदेव चक्की फ्रेश आटा".
- All **self-hosted WOFF2**, subsetted, `font-display: swap`, only the serif + Inter regular preloaded.
- Fluid scale with `clamp()`: Display 40→72 px, H2 30→44, H3 22→26, body 16–17, small 14 (minimum).

### 3.4 Layout & spacing

- 12-col grid, max content width 1240 px, 16 px mobile gutter / 32 px tablet / 48 px desktop.
- Section rhythm: 64 px mobile → 120 px desktop vertical padding.
- Breakpoints tested: 360, 390, 768, 1024, 1440.

### 3.5 Motion (applying the *emil-design-eng* skill)

- Only `transform` and `opacity` animate. No scroll-jacking, no looping decoration.
- Buttons: `scale(0.97)` on `:active`, 160 ms ease-out.
- Cart drawer / mobile nav: `translateX(100%)` → 0, 280 ms `cubic-bezier(0.32, 0.72, 0, 1)`; exit faster than enter.
- Hover effects gated behind `@media (hover: hover) and (pointer: fine)`.
- Section reveals: one-time, 8 px rise + fade, 30–60 ms stagger, disabled under `prefers-reduced-motion`.
- Keyboard-initiated actions never animate.

### 3.6 Core components

`Button` (primary/secondary/ghost/whatsapp), `Eyebrow` (gold rule + caps label), `SectionHeading`, `ProductCard`, `PackShot` (`object-fit: contain` on cream well, fixed aspect ratio), `EditorialImage` (`object-fit: cover`, art-directed crops), `Price` (price + MRP + discount only when both verified), `StockBadge`, `QuantityStepper`, `VariantSelector` (radio group), `Drawer`, `Dialog`, `Toast`, `Breadcrumbs`, `EmptyState`, `Skeleton`, `FormField` (label + hint + error, `aria-describedby`), `WhatsAppButton`, `FloatingWhatsApp`.

### 3.7 Homepage section specification

| # | Section | Design notes | Data source |
| --- | --- | --- | --- |
| 1 | Announcement strip | 36 px, green-900 text on cream, single line, dismissible | `site_settings.announcement` |
| 2 | Header | Ivory, 1 px line border, logo left, nav centre, search/account/bag right; sticky with height shrink 80→64 px; mobile: logo + bag + menu, accessible drawer with focus trap | settings + cart store |
| 3 | Hero | Two-column. Left: eyebrow "ROOTED IN INDIAN FOOD TRADITIONS", DM Serif headline "Everyday goodness. Rooted in tradition.", supporting copy, primary "Explore Our Products", secondary "Our Story", small "Featuring Bhoramdev Chakki Fresh Atta — a Lunia Foods product" link. Right: real Bhoramdev pack shot on a cream/wheat-toned panel with a faint line-art field motif. Mobile: headline → pack image → CTA all within ~1.3 viewports | `site_settings.hero` + featured product |
| 4 | Trust strip | 3–4 short statements, thin gold dividers, line icons. Only substantiable statements (e.g. "Clear product information", "Order online", "Help on WhatsApp") | settings (editable) |
| 5 | Shop by category | Editorial asymmetric grid; active categories show product image + count; inactive ones show "Coming soon" muted, not clickable as a shop | `categories` (active flag + product count) |
| 6 | Featured: Bhoramdev | Brown-accented split panel; pack shot; "Bhoramdev · Chakki Fresh Atta · A Lunia Foods product"; size selector (1 kg / 5 kg); price/MRP; availability; Add to Cart; Enquire on WhatsApp; View Product. Hindi line in Devanagari | `products` + `product_variants` |
| 7 | Our story | Facility gate photo (C) + copy "Tradition in spirit. Thoughtful in every detail." — only verified facts (e.g. facility in Kawardha, Chhattisgarh once confirmed) | `site_settings.story` |
| 8 | Our promise | Three pillars: Product transparency / Thoughtful food essentials / Customer-first experience | settings |
| 9 | Food inspiration | 3 recipe cards (roti, paratha, upma/poha when products are live); image, time, link | `recipes` |
| 10 | Reviews | Renders **only if approved genuine reviews exist**; otherwise section hidden (no fake placeholders on production) | `reviews` (approved) |
| 11 | WhatsApp banner | Green-900 band, "Need a little help choosing? We're here to help." + "Chat with Us on WhatsApp" | WhatsApp settings |
| 12 | Newsletter | Email + consent checkbox text; real insert, duplicate handling, honest success/error | `newsletter_subscriptions` |
| 13 | Footer | Logo, brand line, shop/category links, story, contact, WhatsApp, policies, verified socials only, legal entity + address once confirmed, © year | settings |

---

## 4. Data model (Supabase Postgres)

All tables: `id uuid primary key default gen_random_uuid()`, `created_at`, `updated_at` (trigger), RLS enabled.

| Table | Key columns | Public read? |
| --- | --- | --- |
| `profiles` | `user_id → auth.users`, `full_name`, `phone` | Own row |
| `user_roles` | `user_id`, `role` (`admin`, `staff`) | No (checked via `is_admin()`) |
| `product_brands` | `name`, `slug`, `logo_path`, `description` | Yes |
| `categories` | `name`, `slug` unique, `parent_id`, `image_path`, `sort_order`, `is_active` | Active only |
| `products` | `slug` unique, `name`, `brand_id`, `parent_brand` default 'Lunia Foods', `category_id`, `short_description`, `description`, `ingredients`, `storage_info`, `attributes jsonb`, `seo_title`, `seo_description`, `status` (`draft`/`published`/`archived`), `is_featured`, `data_verified bool` | Published only |
| `product_variants` | `product_id`, `sku` unique, `barcode`, `label` ("5 kg"), `pack_size numeric`, `unit` (g/kg), `price_paise`, `mrp_paise`, `hsn_code`, `gst_rate_bp` (basis points), `weight_grams`, `min_qty`, `max_qty`, `is_active`, `sort_order`; check `price_paise <= mrp_paise` | Via published product |
| `product_images` | `product_id`, `variant_id` nullable, `path`, `alt`, `width`, `height`, `sort_order` | Via published product |
| `inventory` | `variant_id` unique, `on_hand`, `reserved`, `low_stock_threshold` | Derived availability only (view `variant_availability`) |
| `orders` | `reference` unique (e.g. `LF-2610-7Q4K`), `user_id` nullable, `email`, `phone`, `access_token_hash`, `status`, `payment_status`, `fulfilment_status`, `subtotal_paise`, `discount_paise`, `shipping_paise`, `tax_paise`, `total_paise`, `tax_breakdown jsonb`, `shipping_address jsonb`, `billing_address jsonb`, `coupon_code`, `payment_method`, `idempotency_key` unique, `tracking_ref`, `notes` | Own orders only |
| `order_items` | `order_id`, `variant_id`, snapshot of `product_name`, `variant_label`, `sku`, `unit_price_paise`, `qty`, `gst_rate_bp`, `line_total_paise` | With parent order |
| `order_events` | `order_id`, `type`, `from`, `to`, `actor`, `note` (timeline) | With parent order |
| `payments` | `order_id`, `provider`, `razorpay_order_id` unique, `razorpay_payment_id` unique, `status`, `amount_paise`, `raw_event jsonb`, `verified_at` | No (admin only) |
| `webhook_events` | `provider_event_id` unique, `type`, `payload`, `processed_at` — idempotency ledger | No |
| `coupons` | `code` unique (citext), `type` (`percent`/`fixed`), `value`, `min_order_paise`, `max_discount_paise`, `starts_at`, `ends_at`, `usage_limit`, `per_customer_limit`, `eligible_product_ids`, `eligible_category_ids`, `is_active` | No (validated by RPC) |
| `coupon_redemptions` | `coupon_id`, `order_id`, `user_id`/`email` | No |
| `shipping_zones` | `name`, `pincode_prefixes text[]` or explicit list, `flat_fee_paise`, `free_above_paise`, `cod_allowed`, `is_active` | Via RPC |
| `addresses` | `user_id`, address fields | Own rows |
| `enquiries` | `type` (contact/product/whatsapp), `name`, `email`, `phone`, `message`, `product_id`, `status` | Insert only (rate-limited) |
| `reviews` | `product_id`, `user_id`, `order_id`, `rating`, `title`, `body`, `status` (`pending`/`approved`/`rejected`), `is_verified_purchase` | Approved only |
| `recipes` | `slug`, `title`, `summary`, `image_path`, `prep_minutes`, `cook_minutes`, `servings`, `ingredients jsonb`, `steps jsonb`, `related_product_ids`, `status` | Published only |
| `newsletter_subscriptions` | `email` unique (citext), `name`, `consent_text`, `consented_at`, `status` | Insert only via RPC |
| `site_settings` | `key` unique, `value jsonb`, `is_public bool` | Public keys only |
| `audit_logs` | `actor_id`, `action`, `entity`, `entity_id`, `before`, `after`, `ip` | Admin read only |

**Key database functions (security definer, fixed `search_path`):** `is_admin()`, `quote_cart(items jsonb, coupon text, pincode text)`, `validate_coupon(...)`, `subscribe_newsletter(...)`, `submit_enquiry(...)`, `reserve_stock(order_id)`, `release_stock(order_id)`, `mark_order_paid(order_id, payment_id)` (callable by service role only), plus `audit_*` triggers on products, variants, inventory, coupons, settings and order status changes.

**Order access for guests:** `create-order` returns a one-time random access token; only its SHA-256 hash is stored. The confirmation URL is `/order-confirmation/{ref}?t={token}`; `/track-order` requires reference **plus** the email or phone used at checkout and is rate-limited. References alone never reveal an order.

---

## 5. Phased delivery plan

Each phase lists **tasks → deliverables → acceptance criteria**. A phase is done only when its acceptance checks pass on the running app.

### Phase 0 — Project setup & foundations

**Tasks**
1. `git init`, `.gitignore`, `.editorconfig`, Node version pin (`.nvmrc` = 22).
2. Scaffold Astro + TypeScript (strict), add `@astrojs/react`, Tailwind v4, ESLint + Prettier, Vitest, Playwright.
3. Move originals into `assets/reference/` (copy, keep `images/` intact), write `scripts/optimise-images.mjs` (sharp → AVIF/WebP at 480/768/1200/1600, records intrinsic width/height to `src/data/images.json`).
4. Prepare interim logo crop + pack-shot cut-outs; document in `docs/ASSET_MANIFEST.md`.
5. Create `.env.example`, `README.md` skeleton, `CHECKLIST.md`, `docs/BUSINESS_INFO_REQUIRED.md`.
6. Supabase: connect to cloud project, generate typed client, create migration `0001_core.sql` (extensions, enums, `updated_at` trigger, `is_admin()`).
7. Record **baseline**: empty-shell Lighthouse + bundle size.

**Deliverables:** runnable `npm run dev`, CI-ready scripts (`typecheck`, `lint`, `test`, `test:e2e`, `build`), optimised image set, manifest.

**Acceptance:** `npm run build` passes; typecheck/lint clean; images ≤ 150 KB for 1200 px WebP hero variants.

---

### Phase 1 — Brand foundation & premium homepage

**Tasks**
1. `tokens.css`, global styles, self-hosted fonts with subsetting and preload of the two critical files.
2. `BaseLayout.astro`: `<header>/<main>/<footer>`, skip link, SEO head component (title, description, canonical, OG/Twitter), Organization JSON-LD.
3. Announcement strip, Header (desktop nav + accessible mobile drawer with focus trap, Esc to close, `aria-expanded`), Footer.
4. All 13 homepage sections per §3.7, using real assets. Sections with no verified data render their intentional empty/hidden state.
5. Our Story page (facility photo, brand architecture: Lunia Foods → categories → product brands), Contact page (form → `enquiries`), policy page templates rendering admin-managed content with "draft — awaiting business approval" banner until published.
6. Custom 404 with search + key links.
7. Hindi copy lines (Noto Sans Devanagari) used selectively — Bhoramdev tagline, featured section.

**Deliverables:** pixel-refined homepage at 360/390/768/1024/1440, Our Story, Contact, policies, 404.

**Acceptance:** no horizontal overflow at any test width; hero CTA visible within first mobile viewport; LCP element is the hero pack image (preloaded, AVIF); CLS < 0.05; keyboard can reach every control; axe: 0 serious violations.

---

### Phase 2 — Catalogue

**Tasks**
1. Migration `0002_catalog.sql`: brands, categories, products, variants, images, inventory, `variant_availability` view, RLS policies, indexes (`slug`, `category_id`, `status`, trigram index on name for search).
2. `seed.sql`: Lunia Foods parent, **Bhoramdev** brand, categories (Atta & Wheat Flour active; Rice & Poha, Sooji, Maida, Pulses, Spices inactive), Bhoramdev Chakki Fresh Atta with **1 kg and 5 kg** variants. Prices/stock flagged `data_verified = false` and visibly labelled in non-production builds. Sooji/Maida/Poha seeded as **draft**.
3. `/shop`: server-side search (`q`), category, price range, availability, sort (price asc/desc, newest), pagination (12/page) — all URL-driven so results are shareable and crawlable; loading/empty/error states.
4. `/category/[slug]`: category hero, description, products, breadcrumb; inactive category → "Coming soon" page (`noindex`).
5. `/product/[slug]`: gallery (keyboard-navigable, `object-fit: contain`), brand + "A Lunia Foods product", variant selector (each with own price/MRP/SKU/stock), quantity stepper honouring min/max, stock status, Add to Cart, Buy Now, WhatsApp enquiry, description/ingredients/storage shown **only if supplied**, shipping info from settings, related products, Product + Breadcrumb JSON-LD.
6. Search box in header → `/shop?q=` with instant suggestions island (debounced, max 5 results).

**Acceptance:** filters/sort operate on DB data; out-of-stock variant shows disabled Add to Cart; unpublished products 404; JSON-LD validates (schema.org validator) and matches visible price/availability.

---

### Phase 3 — Cart, checkout, payments, orders

**Tasks**
1. Cart store (nanostores, ~1 KB) persisted to `localStorage` as `{variantId, qty}` only — **never prices**. Merge-on-login to a server cart is optional (decide in review).
2. Cart drawer + `/cart` page: add/remove/change qty, variant switch, dedupe by variant, coupon apply/remove, PIN-code shipping estimate, tax line, payable total — all from `quote_cart()` RPC. Unavailable items flagged with remove action.
3. Migration `0003_commerce.sql`: orders, order_items, order_events, payments, webhook_events, coupons, coupon_redemptions, shipping_zones, addresses; `quote_cart`, `validate_coupon`, stock reserve/release functions.
4. GST engine: per-variant HSN + GST rate (basis points); intra-state (CGST+SGST) vs inter-state (IGST) by comparing ship-to state with business state from settings; prices treated as **tax-inclusive** (Indian MRP convention) with tax back-calculated for invoices — confirm with your CA.
5. `/checkout` (React island, RHF + Zod): contact, shipping address (Indian states list, 6-digit PIN validation `^[1-9][0-9]{5}$`, phone `^[6-9][0-9]{9}$`), optional billing, notes, payment method (Razorpay; COD only if enabled and zone allows), order summary from server quote.
6. Edge Function **`create-order`**: validate input (Zod), rate-limit, re-quote from DB, check stock, create `pending` order + snapshot items in one transaction, reserve stock, create Razorpay order (amount in paise, `receipt` = reference), store mapping, return `{ref, razorpayOrderId, keyId, accessToken}`. Idempotency key from client prevents double-submits.
7. Razorpay Checkout script loaded **only on /checkout**; on handler success → Edge Function **`verify-payment`** checks `HMAC_SHA256(order_id|payment_id, key_secret)`; marks payment `authorized_unconfirmed` and redirects to confirmation, which shows "Payment received — confirming" until the webhook lands.
8. Edge Function **`razorpay-webhook`**: verify `X-Razorpay-Signature` against raw body with webhook secret; insert into `webhook_events` (unique event id → duplicate = no-op); on `payment.captured`/`order.paid` → `mark_order_paid()` (amount must equal order total); on `payment.failed` → mark failed and release stock. Pending orders auto-expire after 30 min (scheduled function) releasing stock.
9. `/order-confirmation/[ref]` (token-gated), `/track-order` (ref + email/phone), `/account`, `/account/orders` (Supabase Auth: sign-up, sign-in, sign-out, reset password, profile).
10. **No-credentials mode:** if Razorpay keys are absent, checkout shows "Online payment is being set up — please order via WhatsApp" and refuses to create payment orders. Razorpay **test mode** is used for development; nothing simulates a live success.
11. Invoice (HTML/PDF) generation deferred until legal entity + GSTIN are confirmed — designed but feature-flagged.

**Acceptance:** totals tampered in the client are ignored; double-clicking "Pay" creates one order; webhook replayed 3× = one state change; unpaid order never shows as paid; invalid PIN/coupon produce inline errors; out-of-stock at checkout blocks with a clear message.

---

### Phase 4 — WhatsApp integration

**Tasks**
1. `src/lib/whatsapp.ts`: `normalisePhone()` (digits only, must be `91` + 10 digits or valid E.164 digits), `buildWaLink(phone, message)` → `https://wa.me/<digits>?text=<encodeURIComponent(msg)>`, template renderer with whitelisted placeholders (`{product}`, `{variant}`, `{url}`, `{ref}`, `{items}`), max-length guard.
2. Settings (public subset): `whatsapp.phone`, `default_message`, `product_template`, `cart_template`, `order_template`, `floating_enabled`, `availability_text`.
3. `<WhatsAppButton>` and `<FloatingWhatsApp>` (bottom-right, safe-area insets, lifts above sticky mobile Add-to-Cart bar and cookie banner, hidden on `/checkout` payment step, `aria-label="Chat with Lunia Foods on WhatsApp"`).
4. Product enquiry message uses selected variant (no price/stock claims in the text). Cart enquiry lists name, size, qty, URL + line "This is an enquiry, not a confirmed order; stock is not reserved." Order enquiry includes only reference + status.
5. `whatsapp_click` analytics event with `context` (floating/product/cart/order).
6. Graceful fallback: no valid number → buttons hidden, contact page shows email/form instead.

**Acceptance:** unit tests for encoding with spaces, `&`, `#`, newlines and Hindi text; links open correctly on desktop (WhatsApp Web) and mobile; floating button never overlaps checkout CTAs at 360 px.

---

### Phase 5 — Admin dashboard

**Tasks**
1. Admin auth: Supabase email/password sign-in at `/admin/login`; admin role granted only via SQL/CLI script (`scripts/grant-admin.mjs` with service key run locally) — **no public admin sign-up**. All admin data access goes through RLS (`is_admin()`), so hidden links are not the protection.
2. Shell: sidebar nav, breadcrumb, toasts, confirm dialogs for destructive actions, lazy-loaded routes.
3. **Dashboard:** orders (count), gross sales, paid sales, pending payments, products, low-stock variants, open enquiries, recent orders — date range picker; metric definitions shown in tooltips.
4. **Products:** list/search/filter; create/edit with variants (price, MRP, SKU, barcode, HSN, GST, weight, min/max qty, stock), image upload to Supabase Storage (`product-images` bucket, admin-write/public-read), drag reorder, alt text required, SEO fields with live preview, publish/feature toggles, **"data verified" checkbox required to publish**, archive instead of hard delete when orders reference it.
5. **Categories:** CRUD, slug, image, order, active toggle, nesting (one level).
6. **Orders:** search by ref/email/phone, filters by payment/fulfilment status, detail with items, totals, address, timeline (`order_events`), fulfilment transitions (`processing → packed → shipped → delivered`), tracking ref, cancellation (releases stock), refund status recording. **Marking paid manually** is only possible for COD/offline with a mandatory reason, writes an audit log, and requires the `admin` (not `staff`) role.
7. **Coupons:** percent/fixed, min order, max discount, window, usage + per-customer limits, eligible products/categories, active toggle, usage count.
8. **Content:** hero copy + image, announcement, featured products, category visibility, story copy, recipes CRUD, WhatsApp settings (with live link test), newsletter settings, footer contact, policy pages (markdown editor with preview), socials.
9. **Enquiries:** list, status (new/replied/closed), notes.
10. **Reviews moderation:** approve/reject; only approved shown.
11. **Reports:** date-filtered orders, paid revenue, product/SKU sales, coupon usage, status breakdown; definitions: *Gross sales* = Σ item totals before discounts on paid orders; *Discounts*; *Refunds*; *Net revenue* = gross − discounts − refunds (shipping and tax shown separately). CSV export. Charts built following the *dataviz* skill.

**Acceptance:** anonymous and customer JWTs get RLS errors on every admin mutation (tested); product/price/stock edits persist and appear on storefront after cache window; every admin mutation produces an `audit_logs` row.

---

### Phase 6 — Launch readiness

**Tasks**
1. **SEO:** per-route titles/descriptions, canonical URLs, OG images (pack shot on cream), `sitemap.xml` (published products, active categories, recipes, static pages — excludes admin/account/cart/checkout), `robots.txt`, Organization/WebSite/Product/BreadcrumbList/Recipe JSON-LD; no `aggregateRating` until genuine reviews exist.
2. **Analytics:** GA4, Search Console verification meta, Meta Pixel — loaded only when IDs are set **and** consent given (lightweight consent banner, decline-by-default for non-essential). Events: `product_view`, `add_to_cart`, `remove_from_cart`, `begin_checkout`, `purchase` (fired once from confirmation page only after server reports `paid`, deduped by order ref), `search`, `whatsapp_click`, `newsletter_signup`.
3. **Accessibility pass:** axe in Playwright on every public route; manual keyboard + VoiceOver checks of nav drawer, cart drawer, variant selector, checkout errors.
4. **Performance pass:** Lighthouse (mobile + desktop) on home, shop, product, category, story; fix real bottlenecks; record before/after in `docs/LIGHTHOUSE.md`. Budgets: JS < 40 KB gz on home/product (excluding checkout), LCP < 2.5 s on simulated 4G, CLS < 0.05.
5. **Security pass:** RLS test suite, headers (CSP allowing Razorpay + Supabase + analytics only, HSTS, X-Content-Type-Options, Referrer-Policy, Permissions-Policy), rate limits on enquiry/newsletter/order-lookup/create-order, secret scan of the client bundle.
6. **Animation review** using *find-animation-opportunities* / *improve-animations* skills — confirm motion is restrained and reduced-motion compliant.
7. **Docs:** README (setup, scripts, architecture), `.env.example`, `docs/DEPLOYMENT.md` (Vercel/Cloudflare, Supabase project, Edge Function secrets, Razorpay dashboard webhook URL + events, domain `luniafoods.in` DNS, email/SMTP for auth), `docs/BUSINESS_INFO_REQUIRED.md`, final report.

**Acceptance:** full test suite green; Lighthouse targets met or gaps explained with evidence; no console errors; link checker finds no broken internal links.

---

## 6. Test strategy

| Layer | Tool | What is covered |
| --- | --- | --- |
| Unit | Vitest | money formatting/arithmetic in paise, GST split, WhatsApp link builder & encoding (incl. Hindi), Zod schemas (PIN, phone, address), template renderer |
| Component | React Testing Library | VariantSelector, QuantityStepper limits, CartDrawer, CheckoutForm validation messages, coupon UI states |
| Database | SQL tests on disposable Postgres (+ Supabase cloud branch for final run) | RLS: anon/customer/admin matrix per table; `quote_cart` totals, coupon eligibility/limits, stock reserve/release, idempotent `mark_order_paid` |
| Edge Functions | Deno tests | signature verification (valid/invalid/tampered body), duplicate webhook, amount mismatch, missing credentials state |
| E2E | Playwright (Chromium, mobile + desktop viewports) | browse → filter → PDP → add 2 variants → coupon → checkout validation → Razorpay **test mode** payment (only when test keys are configured) → confirmation; WhatsApp link contents; admin CRUD; non-admin blocked |
| Quality | Lighthouse CI, axe, link checker | targets in Phase 6 |

What will **not** be claimed as tested unless actually configured: live Razorpay payments, real webhook delivery from Razorpay's servers, email delivery, production deployment, real WhatsApp message sending.

---

## 7. Business information required (blocking items in **bold**)

| # | Item | Needed for |
| --- | --- | --- |
| 1 | **Master Lunia Foods logo (vector) and which variant (serif ™ vs sans ®) is official** | Header, footer, favicon, OG image |
| 2 | **Bhoramdev product details: pack sizes for sale (1 kg, 5 kg, others?), SKUs, MRP, selling price, HSN code, GST rate** | Live catalogue |
| 3 | **Legal entity name, registered address, GSTIN (if registered), FSSAI licence number (full)** | Footer, invoices, policies |
| 4 | **Shipping policy: serviceable PIN codes/states, charges, free-shipping threshold, dispatch times** | Checkout, policy page |
| 5 | **Return/refund and cancellation policy** | Policy page, admin workflow |
| 6 | **COD — offered or not, and where** | Checkout |
| 7 | **Razorpay account (KYC complete), test + live keys, webhook secret** | Payments |
| 8 | **Business WhatsApp number** | WhatsApp features |
| 9 | Customer support email/phone and hours (confirm carejfpl@gmail.com or a new domain email) | Contact, footer, auth emails |
| 10 | Professional pack shots (transparent/white bg) for 1 kg & 5 kg atta; front/back label photos | Product gallery |
| 11 | Verified ingredients, storage instructions, shelf life, nutrition values (lab report) | PDP specs |
| 12 | Confirmation of claims: "0% Maida · 100% Atta", "no artificial colour/flavour/preservative" | Copy |
| 13 | Company story facts you're happy to publish (location, facility, year started, people) | Our Story |
| 14 | Social media URLs (real accounts only) | Footer |
| 15 | Launch status of Sooji / Maida / Poha (and which logo version their packs use) | Category activation |
| 16 | Domain access for `luniafoods.in` (DNS) and preferred host (Vercel vs Cloudflare) | Deployment |
| 17 | GA4 / Meta Pixel / Search Console IDs (optional) | Analytics |
| 18 | Privacy policy & terms — reviewed by your legal advisor (we provide drafts) | Policies |

---

## 8. Decisions to confirm before build

1. **Framework:** Astro + React islands (recommended, above) vs pure React + Vite SPA with prerendering.
2. **Supabase project:** create a new project now (you add the URL + anon key + service key to `.env`), or build against the schema with local SQL tests first and connect later.
3. **Guest checkout:** enabled with token + email/phone verification (recommended) or account required.
4. **Tax-inclusive pricing:** selling price includes GST (recommended, Indian convention) — confirm with your accountant.
5. **Hosting:** Vercel (simplest with Astro SSR) or Cloudflare Pages.

---

## 9. Skills used during the build

| Skill | Where |
| --- | --- |
| `emil-design-eng` | Interaction and motion rules (§3.5): press feedback, drawer curves, hover gating, reduced motion |
| `animate` / `find-animation-opportunities` / `improve-animations` | Phase 1 implementation of the few purposeful animations; Phase 6 motion audit |
| `dataviz` | Admin dashboard KPI tiles and report charts |
| `pdf` | Invoice PDF generation once legal/GST details are confirmed |
| `xlsx` | Optional report exports beyond CSV, if wanted |

---

## 10. Definition of done (from the brief's acceptance tests)

- [ ] Storefront: homepage, nav, DB-driven categories, search & filters, correct variants, images, out-of-stock not purchasable
- [ ] Cart: add / qty / remove / totals / invalid coupon rejected / server revalidation at checkout
- [ ] Checkout: validation, PIN handling, server totals, no duplicates, success & failure states, verified idempotent webhooks, unpaid never marked paid
- [ ] WhatsApp: floating (desktop + mobile), product & cart messages correct, encoding incl. Hindi, graceful fallback
- [ ] Admin: unauthenticated & non-admin blocked at DB level, product CRUD, price/stock persist, order statuses, server-side coupons, reports from real data
- [ ] SEO & performance: metadata, canonicals, sitemap, valid Product schema, optimised images, no console errors, no broken links, Lighthouse mobile + desktop recorded
- [ ] Final run: typecheck, lint, unit, build, integration, Playwright — all green
- [ ] Docs: README, `.env.example`, deployment & domain guide, business-info list, final report with known limitations
