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
- ⚠️ Lighthouse mobile LCP: home 2.4 s ✅. Our Story 2.5 s sits on the target, not under it → Phase 6

## Phase 2: Catalogue ⬜

## Phase 3: Cart, checkout, payments ⬜

## Phase 4: WhatsApp ⬜

## Phase 5: Admin ⬜

## Phase 6: Launch readiness ⬜
