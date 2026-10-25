# Lunia Foods: storefront and admin

E-commerce site for **Lunia Foods**, launching with **Bhoramdev Chakki Fresh Atta**.
The approved plan is in [`PLAN.md`](PLAN.md) and progress is tracked in [`CHECKLIST.md`](CHECKLIST.md).

> **Status:** Phases 0–4 done (foundations, brand, catalogue, cart/checkout/orders, WhatsApp in demo mode). See CHECKLIST.md, [docs/PAYMENTS.md](docs/PAYMENTS.md) and [docs/WHATSAPP.md](docs/WHATSAPP.md).

## Stack

Astro 7 (static for now, SSR adapter to come) · React 19 islands · TypeScript 6 (strictest) · Tailwind CSS 4 ·
Supabase (Postgres, Auth, Storage, Edge Functions, RLS) · Razorpay (Phase 3, test mode) ·
Vitest + Testing Library · Playwright · Lighthouse.

TypeScript is pinned to 6.0.x because `@astrojs/check` and `typescript-eslint` do not support TS 7 yet.

## Setup

```bash
nvm use            # Node 22 (Astro 7 needs ≥ 22.12)
npm install
cp .env.example .env   # fill in Supabase keys; never commit .env
npx playwright install chromium
npm run dev        # http://localhost:4321
```

The app builds and runs without `.env`. Supabase-backed features detect the missing config
(`isSupabaseConfigured()`) and fall back to safe defaults.

### Local Supabase (development)

```bash
npx supabase start -x vector,logflare   # Docker; applies supabase/migrations
```

Write the local URL and keys into `.env.local` (git-ignored, overrides `.env`). The values come from
`npx supabase status -o env`. Delete `.env.local` once real cloud keys are in `.env`. Studio runs at
http://127.0.0.1:54323 and the Mailpit auth inbox at http://127.0.0.1:54324.

**Edge Functions (orders & payments).** Run them locally with the secrets file:

```bash
npx supabase functions serve --env-file supabase/functions/.env
```

`supabase/functions/.env` is git-ignored and needs `ORDER_TOKEN_SECRET`. Leave the Razorpay keys out to stay in
no-credentials mode, where online payment is refused and COD works only if enabled. See docs/PAYMENTS.md.

**Catalogue preview.** Seed products are drafts (unverified), so the public shop is empty until real
data is entered and verified. To browse the DEV SEED catalogue locally, start the dev server with
`CATALOG_PREVIEW=unverified npm run dev`. It only works on localhost, and every previewed item is labelled
"DEV SEED — NOT LIVE" and cannot be bought.

**Test fixtures.** E2E tests create and remove their own published fixture products (`e2e-*`) in the
**local** Supabase and refuse to run against a remote project. For manual QA:
`node --experimental-strip-types scripts/fixtures.mts up|down`.

**Admin.** `/admin` (staff and admin roles). Grant access with `node scripts/grant-admin.mjs <email> [--role staff]`.
See docs/ADMIN.md for roles, publishing rules and the audit log.

**`PUBLIC_SITE_URL` must equal the public origin.** Astro's CSRF check rejects form POSTs whose `Origin`
does not match `site`.

## Scripts

| Script                                                                                               | What it does                                                                                                                                             |
| ---------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev` / `build` / `preview`                                                                  | Astro dev server, production build, and a server for the build                                                                                           |
| `npm run typecheck`                                                                                  | `astro check` + `tsc --noEmit`                                                                                                                           |
| `npm run lint`                                                                                       | ESLint (TS strict, Astro, jsx-a11y strict, react-hooks), zero warnings allowed                                                                           |
| `npm run format` / `format:check`                                                                    | Prettier                                                                                                                                                 |
| `npm run test`                                                                                       | Vitest unit/component tests                                                                                                                              |
| `npm run test:db`                                                                                    | Applies all migrations to a throwaway local Postgres and runs `supabase/tests/*.test.sql`. Needs Postgres binaries; set `PG_BIN` if they are not on PATH |
| `npm run test:e2e`                                                                                   | Playwright (mobile + desktop) against the production build on port 4330                                                                                  |
| `npm run assets:interim`                                                                             | Rebuilds the interim logo/pack crops in `assets/derived/`                                                                                                |
| `npm run images`                                                                                     | Rebuilds `public/images/` (AVIF + WebP) and `src/data/images.json`                                                                                       |
| `npm run db:types`                                                                                   | Generates `src/types/database.ts` from the Supabase project (needs `.env`)                                                                               |
| `npm run check`                                                                                      | typecheck → lint → test → build                                                                                                                          |
| `node scripts/grant-admin.mjs <email> [--role admin\|staff] [--revoke] [--create --password-file f]` | Gives (or removes) admin/staff access; never prints passwords                                                                                            |
| `npm run check:functions` / `test:functions`                                                         | Deno type-check / integration tests for the Edge Functions (local Supabase; Razorpay API replaced by a test double)                                      |
| `npm run scan:secrets`                                                                               | After a build: fails if any server secret (or a live-key pattern) is in `dist/client`                                                                    |
| `npm run budget:js -- <baseUrl> [paths]`                                                             | JS budget check (< 40 KB gz per page) against a running build                                                                                            |
| `node scripts/lighthouse.mjs "<label>" [routes]`                                                     | Records Lighthouse mobile + desktop scores to `docs/LIGHTHOUSE.md`, measured through `scripts/gzip-proxy.mjs` (production-like compression)              |

## Layout

```
assets/reference/   original images (unchanged)     assets/derived/   interim crops
public/images/      generated AVIF/WebP             scripts/          asset, DB and Lighthouse tooling
src/lib/            money (paise), supabase clients  src/data/         generated image metadata
supabase/           config, migrations, SQL tests    tests/            unit + e2e
docs/               asset manifest, business info, Lighthouse log, admin/payments/WhatsApp guides
src/admin/          admin SPA (mounted at /admin)
```

## Launch features (Phase 6)

- **SEO:** per-page titles, descriptions, canonicals and OG images; `/sitemap.xml` (published + verified only);
  `/robots.txt`; JSON-LD for Organization, WebSite, Product, BreadcrumbList and Recipe. There's no
  `aggregateRating` until genuine approved reviews exist.
- **Indexing is opt-in:** set `SITE_INDEXABLE=true` on production only. Every other deploy sends `noindex`.
- **Analytics:** GA4 and Meta Pixel load only when IDs are set **and** the visitor clicks "Allow analytics".
  Events: `product_view`, `add_to_cart`, `remove_from_cart`, `begin_checkout`, `purchase` (only once paid,
  once per order), `search`, `whatsapp_click`, `newsletter_signup` (`src/lib/analytics.ts`).
- **Security:** a CSP with per-page script hashes (no `unsafe-inline`/`unsafe-eval` for scripts), HSTS,
  nosniff, frame denial, Permissions-Policy; rate limits on enquiries, newsletter, order creation and order
  lookup (SQL-tested).
- Deploying: **docs/HOSTINGER.md** (checklist) and **docs/DEPLOYMENT.md** (background). `npm start` runs the built server (`node dist/server/entry.mjs`, `HOST`/`PORT` from the environment).

## Rules this codebase enforces

- Money is stored and calculated as integer paise (`src/lib/money.ts`) and recalculated on the server.
- The service-role key is only importable from `src/lib/supabase/server.ts`, and ESLint fails the build otherwise.
- Every public table has RLS enabled, and a SQL test checks this.
- Excluded reference images can never be published (optimiser guard + unit test).
- No prices, reviews, claims or business facts are invented. See `docs/BUSINESS_INFO_REQUIRED.md`.

## Migrations

Files in `supabase/migrations/` use Supabase CLI timestamp names. PLAN.md's `0001_core.sql` is
`20261012000001_core.sql`. To apply them to the cloud project once `.env` exists:

```bash
npx supabase link --project-ref <ref>
npx supabase db push
```
