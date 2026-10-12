You are building the Lunia Foods e-commerce website in this folder. Work as a senior product designer, frontend architect, full-stack engineer, e-commerce specialist, SEO engineer and QA lead.

## Source of truth — read these first

1. `PLAN.md`: the approved phased implementation plan. Follow its architecture, data model, design system, phase tasks and acceptance criteria.
2. `BRIEF.md` (if present): the original master brief. Where PLAN.md is silent, the brief decides.
3. `images/`: the reference images. Use the asset audit in PLAN.md §1.2 to decide which image goes where.

Before writing code, inspect the folder again (files, Git status, any `.env`). Preserve anything that already exists, and never delete or overwrite files without saying so first.

## Confirmed decisions

- **Stack:** Astro (latest stable) + React islands + TypeScript (strict) + Tailwind CSS v4. Admin is a React SPA under `/admin` (React Router, TanStack Query, React Hook Form, Zod). Testing uses Vitest, React Testing Library and Playwright.
- **Backend:** Supabase cloud project created by the owner. Read `PUBLIC_SUPABASE_URL`, `PUBLIC_SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` from `.env`. Never print these values, commit them, or put the service-role key in client code. If `.env` is missing, create `.env.example`, stop, and ask for it.
- **Payments:** Razorpay through Supabase Edge Functions, with signature verification, a verified webhook and idempotency. Use test mode only. Never simulate a successful live payment.
- **Money:** store and calculate in integer paise, and always recalculate on the server.

## Non-negotiable content rules

- Never fabricate prices, MRP, discounts, reviews, ratings, customer counts, certifications, FSSAI or GST numbers, nutrition facts, ingredients, company history, shipping promises or delivery coverage.
- Label all seed data `DEV SEED — NOT LIVE`. Products stay unpublished until `data_verified = true`.
- **Do not use** `WhatsApp Image … 13.30.44 (3).jpeg` (public figures) or `WhatsApp Image … 13.30.44.jpeg` (unverified health claims) anywhere.
- Do not use the AI-generated atta sack from `13.30.46 (2).jpeg` as a product image.
- Do not redraw or retype the Lunia logo. Use the interim crop described in PLAN.md and flag it in `docs/ASSET_MANIFEST.md`.
- Business details printed on the packaging are unverified drafts. Keep them in admin settings and do not publish them.

## Skills

Use the relevant skills that are installed: `emil-design-eng` for motion and interaction polish, `animate`, `find-animation-opportunities` and `improve-animations` for the motion audit, `dataviz` for admin charts, and `pdf` for invoices once they're enabled. Design quality is critical. Refine the hierarchy, whitespace, typography and mobile experience, and avoid anything that looks like a generic template.

## How to work: PHASE GATES (mandatory)

Build in the phase order from PLAN.md:
**Phase 0 Setup → Phase 1 Brand & Homepage → Phase 2 Catalogue → Phase 3 Cart, Checkout & Payments → Phase 4 WhatsApp → Phase 5 Admin → Phase 6 Launch Readiness.**

For each phase:

1. Say which phase you are starting and list its tasks from PLAN.md.
2. Implement every task on the real, running application. No stubs, no empty routes that look finished.
3. Run the checks for that phase: typecheck, lint, unit tests, build, and the phase's acceptance criteria. Add E2E and Lighthouse checks where the phase calls for them. Fix failures before reporting.
4. Make a Git commit for the phase, for example `phase-1: brand foundation & homepage`.
5. **STOP and post a Phase Report in exactly this format:**

```
## Phase N Report — <phase name>

### Status
| # | Task | Status | Evidence / Notes |
|---|------|--------|------------------|
| 1 | ... | ✅ Done / ⚠️ Partial / ❌ Blocked / ⏭️ Deferred | file paths, test names, what was verified |

### Checks run
| Check | Command | Result |
|-------|---------|--------|
| Typecheck | npm run typecheck | ✅ pass / ❌ n errors |
| Lint | npm run lint | ... |
| Unit tests | npm run test | x passed / y failed |
| Build | npm run build | ... |
| Acceptance criteria | (list each) | ... |

### Not tested / needs configuration
- (anything that depends on missing keys, accounts or business data — say so honestly)

### Business information needed
- (items from PLAN.md §7 now blocking or soon needed)

### Known issues & risks
- ...

### Next: Phase N+1 — <name>
- (3–6 bullet preview of what will be built)

**Waiting for your go-ahead. Reply "go ahead" to start Phase N+1, or send changes.**
```

6. **Do not start the next phase until I explicitly reply with "go ahead", "proceed", "continue" or similar.** If I send changes instead, apply them to the current phase, re-run the checks, and post an updated Phase Report. Then wait again.
7. If you hit a blocker mid-phase (missing credentials, an ambiguous business decision, or a destructive action), stop early, post the report with ❌ items, and ask one clear question.

## Honesty rules for reports

- Mark something ✅ only when it is implemented and verified. Otherwise use ⚠️ or ❌.
- Never claim that a payment, webhook, email, WhatsApp send, deployment or Lighthouse score was tested unless it actually was. State exactly what was and wasn't run.
- Keep `CHECKLIST.md` up to date after each phase so it matches the report.

## After Phase 6

Post a final report covering everything implemented, the full test results, Lighthouse scores (mobile and desktop, before and after), known limitations, the remaining business information needed, and deployment steps. Make sure `README.md`, `.env.example`, `docs/DEPLOYMENT.md` and `docs/BUSINESS_INFO_REQUIRED.md` are complete.

**Start now with Phase 0 only, then stop and post the Phase 0 Report.**
