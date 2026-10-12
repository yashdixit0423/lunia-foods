# Build checklist

Legend: ✅ done and verified · ⚠️ partial · ❌ blocked · ⏭️ deferred · ⬜ not started

## Phase 0: Project setup and foundations (awaiting go-ahead)

- ✅ Git repo, `.gitignore`, `.editorconfig`, `.nvmrc` (22)
- ✅ Astro 7 + TS strictest + React 19 + Tailwind 4 + ESLint + Prettier + Vitest + Playwright
- ✅ Originals copied to `assets/reference/` (`images/` untouched)
- ✅ `scripts/optimise-images.mjs`: AVIF/WebP at 480/768/1200/1600 + native, `src/data/images.json`
- ⚠️ Interim logo crop + pack-shot crop: done and documented, but a crop rather than a true cut-out (needs pro pack shots)
- ✅ `.env.example`, `README.md`, `CHECKLIST.md`, `docs/BUSINESS_INFO_REQUIRED.md`, `docs/ASSET_MANIFEST.md`
- ⚠️ Supabase: CLI config, typed client, `0001_core` migration written and tested on local Postgres.
  ❌ Not connected or applied to the cloud project because `.env` is missing. DB types are hand-written, not generated
- ✅ Baseline Lighthouse + bundle size recorded (`docs/LIGHTHOUSE.md`)

## Phase 1: Brand foundation and homepage ⬜

## Phase 2: Catalogue ⬜

## Phase 3: Cart, checkout, payments ⬜

## Phase 4: WhatsApp ⬜

## Phase 5: Admin ⬜

## Phase 6: Launch readiness ⬜
