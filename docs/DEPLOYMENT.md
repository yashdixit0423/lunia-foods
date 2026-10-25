# Deployment

> **Hostinger:** step-by-step checklist in [docs/HOSTINGER.md](HOSTINGER.md). Production is migrations only; `supabase/seed.sql` is for local development and is never run by `db push`.

Status: **not deployed yet.** Everything below has been run against the local Supabase stack. The cloud steps
are written from that setup and still need a first real run. Items marked ⚠️ depend on business decisions or
accounts (docs/BUSINESS_INFO_REQUIRED.md #7, #16, #17).

## 1. Supabase project

1. Create a project in the **Mumbai (ap-south-1)** region. Copy the URL, anon key and service-role key into the
   host's environment (section 3), never into git.
2. Apply the schema:
   ```bash
   npx supabase link --project-ref <ref>
   npx supabase db push          # applies supabase/migrations/* in order
   ```
3. Turn on the **pg_cron** extension (Database → Extensions) before `db push`. Migration 0004 schedules
   unpaid-order expiry every 5 minutes.
4. Storage: migration 0006 creates the `product-images` and `media` buckets (public read, admin-only write).
5. Run the SQL test suite against a **branch** or a throwaway project, never production. Locally:
   `npm run test:db` and `npm run test:db:supabase`.
6. Create the first admin (the password goes in a file, never on the command line):
   ```bash
   node scripts/grant-admin.mjs owner@<domain> --create --password-file ./pw.txt && rm ./pw.txt
   ```

### Auth (customer accounts + admin sign-in)

- Authentication → URL configuration: **Site URL** `https://luniafoods.in`; **Redirect URLs**
  `https://luniafoods.in/account/reset-password`.
- Authentication → SMTP: set a real sender ⚠️ (BUSINESS_INFO #9, e.g. `orders@luniafoods.in`). Supabase's
  built-in mailer is rate-limited and meant for testing only.
- Leave sign-ups enabled for customers. Admin access comes only from `user_roles` (grant-admin script), never
  from signing up.

## 2. Edge Functions (orders & payments)

```bash
npx supabase secrets set ORDER_TOKEN_SECRET="$(openssl rand -base64 48)"
# ⚠️ when the Razorpay account exists — TEST keys first:
npx supabase secrets set RAZORPAY_KEY_ID=rzp_test_… RAZORPAY_KEY_SECRET=… RAZORPAY_WEBHOOK_SECRET=…
npx supabase functions deploy create-order
npx supabase functions deploy verify-payment
npx supabase functions deploy razorpay-webhook --no-verify-jwt   # authenticates by HMAC signature
```

Without Razorpay keys the site runs in **no-credentials mode**: online payment is refused with a clear
message, and COD works only if enabled in admin (Settings → Checkout, and per delivery zone).

**Razorpay dashboard → Webhooks** ⚠️

- URL: `https://<ref>.supabase.co/functions/v1/razorpay-webhook`
- Secret: the same value as `RAZORPAY_WEBHOOK_SECRET`
- Events: `payment.captured`, `order.paid`, `payment.failed`

Do one real **test-mode** payment end to end (docs/PAYMENTS.md, "Running a real test-mode payment") before
switching to live keys. To go live, replace the three Razorpay secrets with live values and change
`PUBLIC_RAZORPAY_KEY_ID`.

## 3. Web host

The app is Astro SSR (`output: 'server'`) with the **Node adapter**, which is what was built and tested.
`npm run build` produces `dist/`; run it with `node dist/server/entry.mjs` (`HOST`/`PORT` env vars). Any
Node 22 host works (Render, Railway, Fly.io, a VPS behind a CDN).

⚠️ Vercel or Cloudflare (PLAN §8.5, BUSINESS_INFO #16): swap `@astrojs/node` for `@astrojs/vercel` or
`@astrojs/cloudflare` in `astro.config.mjs`. That's a config-only change, but **untested**. Re-run the full
test suite and check the response headers after switching.

### Environment variables (host)

| Variable                                          | Required        | Notes                                                                                                          |
| ------------------------------------------------- | --------------- | -------------------------------------------------------------------------------------------------------------- |
| `PUBLIC_SITE_URL`                                 | yes             | `https://luniafoods.in`, exactly the public origin (CSRF check, canonical URLs, sitemap)                       |
| `PUBLIC_SUPABASE_URL`, `PUBLIC_SUPABASE_ANON_KEY` | yes             | Needed **at build time too**: the CSP names the Supabase origin                                                |
| `SUPABASE_SERVICE_ROLE_KEY`                       | yes             | Server only. `npm run scan:secrets` after each build proves it isn't in the client bundle                      |
| `PUBLIC_RAZORPAY_KEY_ID`                          | for online pay  | Public key id (test, then live)                                                                                |
| `SITE_INDEXABLE`                                  | production only | `true` **only** on the real domain. Anything else sends `X-Robots-Tag: noindex` and `robots.txt` `Disallow: /` |
| `PUBLIC_GA4_ID`, `PUBLIC_META_PIXEL_ID`           | optional ⚠️     | When set, the consent banner appears. Nothing loads until a visitor allows analytics                           |
| `PUBLIC_GSC_VERIFICATION`                         | optional        | Search Console HTML-tag token                                                                                  |

`PUBLIC_*` values are inlined at build time, so **rebuild after changing them**.

### Headers

Server-rendered responses carry `Content-Security-Policy` (per-page script hashes, no `unsafe-inline` or
`unsafe-eval` for scripts), HSTS (2 years), `X-Content-Type-Options`, `Referrer-Policy`,
`Permissions-Policy`, `X-Frame-Options` and `Cross-Origin-Opener-Policy` (src/middleware.ts,
astro.config.mjs). Static files under `/_astro/`, `/images/` and `/fonts/` are served by the adapter or CDN
without the middleware. Set `X-Content-Type-Options: nosniff` and long-lived immutable caching for
`/_astro/*` there. Submit the domain to the HSTS preload list only once HTTPS is final everywhere.

## 4. Domain `luniafoods.in` ⚠️ (BUSINESS_INFO #16)

- Point the apex and `www` at the host (A/ALIAS or CNAME, as the host specifies). Redirect `www` → apex with a 301.
- HTTPS only; HTTP → HTTPS 301.
- If email will use the domain: add the SMTP provider's SPF, DKIM and DMARC records.

## 5. After the first deploy

```bash
npm run build && npm run scan:secrets          # no secrets in the browser bundle
npm run budget:js -- https://luniafoods.in / /product/<slug>
node scripts/lighthouse.mjs "production" /      # or PageSpeed Insights on the live URL
```

- Check `https://luniafoods.in/robots.txt` lists the sitemap, and `/sitemap.xml` lists only published,
  verified products.
- Submit the sitemap in Search Console.
- Place a COD order (if enabled) and a Razorpay **test** payment. Confirm the confirmation page, the admin
  order and the webhook row.
- Backups: the Supabase Pro plan has daily backups. Turn on PITR before taking real orders. Export the
  `orders`, `order_items`, `payments` and `audit_logs` tables monthly as an off-site copy.
- Monitoring: the host's uptime check on `/` and `/sitemap.xml`; Supabase → Logs for Edge Function errors
  (`razorpay-webhook` 4xx/5xx means payments aren't being confirmed).
