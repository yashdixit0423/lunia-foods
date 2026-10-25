# Going live on Hostinger: checklist

Work through these steps in order. Steps that depend on Hostinger's panel say "in Hostinger's Node.js app
settings". Use whatever their current panel calls it. More background: docs/DEPLOYMENT.md.

**Never use these in production:** `supabase/seed.sql` (dev placeholder products), the E2E test fixtures,
`.admin-demo-credentials`, `CATALOG_PREVIEW`. Production gets **migrations only**.

## 1. Before you start, have these ready

- [ ] A Supabase **cloud** project (region: Mumbai). You'll need its URL, anon key and service-role key.
- [ ] Razorpay keys: **test** keys first, live keys after one successful test payment.
- [ ] Access to the `luniafoods.in` DNS settings.
- [ ] Your computer with this project, Node 22 and the Supabase CLI (`npx supabase --version`).

## 2. Set up the Supabase cloud database (from your computer)

1. In the Supabase dashboard, enable the **pg_cron** extension (Database → Extensions).
2. Link the project and apply the migrations:
   ```bash
   npx supabase link --project-ref <project-ref>
   npx supabase db push
   ```
   `db push` applies `supabase/migrations/*` only. It never runs `seed.sql`. **Do not** add
   `--include-seed`, and never run `supabase db reset` against the cloud project.
3. Check the result. These are expected: the WhatsApp number `+91 94241 30839`, 6 categories (only
   "Atta & Wheat Flour" active), 2 brands, **0 products**.
4. Authentication → URL configuration: Site URL `https://luniafoods.in`; Redirect URL
   `https://luniafoods.in/account/reset-password`. Set up SMTP for real emails (see DEPLOYMENT.md §1).

## 3. Edge Functions (orders and payments)

```bash
npx supabase secrets set ORDER_TOKEN_SECRET="$(openssl rand -base64 48)"
npx supabase secrets set RAZORPAY_KEY_ID=rzp_test_… RAZORPAY_KEY_SECRET=… RAZORPAY_WEBHOOK_SECRET=…
npx supabase functions deploy create-order
npx supabase functions deploy verify-payment
npx supabase functions deploy razorpay-webhook --no-verify-jwt
```

## 4. Razorpay webhook

In the Razorpay dashboard (test mode first), add a webhook:

- URL: `https://<project-ref>.supabase.co/functions/v1/razorpay-webhook`
- Secret: the same value as `RAZORPAY_WEBHOOK_SECRET`
- Events: `payment.captured`, `order.paid`, `payment.failed`

## 5. Create the Node.js app on Hostinger

1. **Node version:** 22 (matches `.nvmrc`). Choose it in Hostinger's Node.js app settings.
2. **Code:** connect the Git repository (preferred), or upload the project as a zip **without**
   `node_modules`, `dist`, `.env`, `.env.local`, `.admin-demo-credentials` and `supabase/functions/.env`.
3. **Environment variables:** add them in Hostinger's Node.js app settings **before the first build**,
   because `PUBLIC_*` values are baked in at build time. The full list is in the PRODUCTION section of
   `.env.example`:
   - `PUBLIC_SITE_URL=https://luniafoods.in`
   - `SITE_INDEXABLE=true`
   - `PUBLIC_SUPABASE_URL`, `PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (cloud values)
   - `PUBLIC_RAZORPAY_KEY_ID`
   - optional: `PUBLIC_GA4_ID`, `PUBLIC_META_PIXEL_ID`, `PUBLIC_GSC_VERIFICATION`
4. **Build command:** `npm ci && npm run build`
5. **Start command:** `npm start` (runs `node dist/server/entry.mjs`; it listens on the `HOST` and `PORT`
   that Hostinger provides). If the panel asks for an entry file, use `dist/server/entry.mjs`.
6. Start the app and open the temporary URL Hostinger gives you. The homepage should load.

## 6. Domain and SSL

1. Point `luniafoods.in` (and `www`) at the app as Hostinger's Node.js app settings describe.
2. Turn on SSL/HTTPS for the domain and make HTTP redirect to HTTPS. Redirect `www` to `luniafoods.in`.
3. If you changed `PUBLIC_SITE_URL` after the first build, rebuild.

## 7. Create the first admin (from your computer)

Use the **cloud** values inline, so the script can't pick up your local `.env.local` by mistake:

```bash
PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co SUPABASE_SERVICE_ROLE_KEY=<service-role-key> \
  node scripts/grant-admin.mjs owner@luniafoods.in --create --password-file ./pw.txt
rm ./pw.txt
```

(Write the password into `pw.txt` first with `chmod 600 pw.txt`. The script never prints it.) Then sign
in at `https://luniafoods.in/admin` and add the real products. Tick "Data verified" only once the owner
has confirmed prices and details.

## 8. Smoke test after launch (10 minutes)

- [ ] `https://luniafoods.in` loads over HTTPS with no browser warnings.
- [ ] `/robots.txt` shows `Sitemap: https://luniafoods.in/sitemap.xml` (not `Disallow: /`).
- [ ] `/sitemap.xml` lists `https://luniafoods.in/...` URLs and only published products.
- [ ] The floating WhatsApp button opens a chat with **+91 94241 30839** and a pre-filled message.
- [ ] `/admin` sign-in works. Create a product, verify it, publish it, and check it appears on the shop.
- [ ] Place a **COD** test order (if COD is enabled), then cancel it in admin.
- [ ] Make one Razorpay **test-mode** payment. The confirmation page should say "Payment confirmed", and
      the order should show as paid in admin. Then switch to live keys (Supabase secrets and
      `PUBLIC_RAZORPAY_KEY_ID`, then rebuild).
- [ ] Submit the sitemap in Google Search Console.
