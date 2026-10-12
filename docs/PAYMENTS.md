# Payments & orders

## Flow

```
Browser (checkout)                Astro server (same origin)        Supabase Edge Functions           Postgres
──────────────────                ──────────────────────────        ───────────────────────           ────────
POST /api/quote  ───────────────▶ quote_cart() (anon RPC) ─────────────────────────────────────────▶ prices, GST, shipping
POST /api/checkout/order ───────▶ forwards (user JWT or anon) ───▶ create-order ──────────────────▶ create_order(): re-quote,
                                                                    │                                 lock + reserve stock,
                                                                    └─▶ Razorpay Orders API           snapshot items
◀── { reference, accessToken, razorpay.orderId }
Razorpay Checkout modal (checkout.js loaded on /checkout only)
POST /api/checkout/verify ──────▶ forwards ─────────────────────▶ verify-payment ────────────────▶ record_payment_authorized()
                                                                    (HMAC order_id|payment_id)        → "authorized", NOT paid
Razorpay ─────────────────────────────────────────────────────────▶ razorpay-webhook ──────────────▶ process_razorpay_webhook()
                                                                    (HMAC of raw body)                → mark_order_paid() if the
                                                                                                        amount matches exactly
```

- **Only the verified webhook can mark an order paid** (`payment.captured` / `order.paid`). The checkout handler's success only records "authorized — confirming"; the confirmation page polls until the webhook lands.
- **Server pricing only.** The browser sends variant ids and quantities. `create_order` calls the same `quote_cart()` the cart uses, ignoring any client totals.
- **Idempotency.** The browser derives a key from a per-visit salt plus a fingerprint of the submission. Concurrent duplicates serialise on an advisory lock, and the second request receives the first order. There is exactly one Razorpay order per order (`claim_razorpay_slot`).
- **Webhook idempotency.** `webhook_events(provider, provider_event_id)` is unique, so a replayed event is a no-op (`duplicate`).
- **Stock.** Online orders reserve stock, which turns into a deduction on payment and is released on failure or expiry. COD orders deduct immediately. Unpaid online orders expire after `checkout.order_expiry_minutes` (default 30) through `pg_cron` every 5 minutes. A capture that arrives after expiry is still recorded as paid and flagged `paid_after_release` for review.
- **Guest access.** `create-order` returns a token derived as `HMAC(ORDER_TOKEN_SECRET, idempotency key)`, and only its SHA-256 is stored. The confirmation URL is `/order-confirmation/{ref}?t={token}` (noindex, no-store, no-referrer). `/track-order` needs the reference plus the checkout email or phone, is rate-limited, and never shows the address.

## Configuration

| Where                                            | Variable                                 | Notes                                                                                                           |
| ------------------------------------------------ | ---------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Edge Function secrets (`supabase secrets set …`) | `ORDER_TOKEN_SECRET`                     | Random 32+ bytes. **Required** for any ordering, including COD                                                  |
| Edge Function secrets                            | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | Use test keys first. When absent, online payment is refused (no-credentials mode)                               |
| Edge Function secrets                            | `RAZORPAY_WEBHOOK_SECRET`                | From the Razorpay dashboard webhook. When absent, the webhook returns 503                                       |
| Site env (`.env`)                                | `PUBLIC_RAZORPAY_KEY_ID`                 | Same key id. When absent, "Pay online" shows "being set up"                                                     |
| `site_settings.checkout`                         | `cod_enabled`                            | Off until the business confirms COD (BUSINESS_INFO #6). Zones also need `cod_allowed`                           |
| `site_settings.tax`                              | `business_state`                         | ISO code of the registered state (e.g. `CG`). Empty means only total GST is shown, with no CGST/SGST/IGST split |
| `shipping_zones`                                 | —                                        | **Required.** With no active zone, checkout says delivery is being set up (BUSINESS_INFO #4)                    |

Razorpay dashboard → Webhooks:

- URL: `https://<project-ref>.supabase.co/functions/v1/razorpay-webhook`
- Events: `payment.captured`, `order.paid`, `payment.failed`
- Secret: the same value as `RAZORPAY_WEBHOOK_SECRET`

`supabase/config.toml` sets `verify_jwt = false` for `razorpay-webhook` only. It authenticates by HMAC signature instead.

## What has been tested, and what has not

| Area                                                                                                             | Status                               | How                                                                                                      |
| ---------------------------------------------------------------------------------------------------------------- | ------------------------------------ | -------------------------------------------------------------------------------------------------------- |
| Pricing, GST split, coupons (incl. 1-paisa allocation), shipping zones, tampered carts                           | ✅                                   | 67 SQL assertions (`supabase/tests/0004_commerce.test.sql`) on Supabase Postgres 17 and vanilla Postgres |
| Order creation, idempotency (incl. concurrent double submit), stock reserve/deduct/release, expiry, late capture | ✅                                   | SQL tests + Deno integration tests (`npm run test:functions`, run 5× to check the race fix)              |
| Payment and webhook signature verification (valid / tampered / wrong secret / unsigned)                          | ✅                                   | Unit tests against Node's crypto + Deno handler tests with locally generated **test** secrets            |
| Webhook replay ×3 → one state change; amount mismatch; `payment.failed`                                          | ✅                                   | Deno handler tests against the local DB                                                                  |
| COD checkout end-to-end in a browser, tampered request body, double click                                        | ✅                                   | Playwright (`tests/e2e/phase3.spec.ts`)                                                                  |
| Razorpay Orders API call                                                                                         | ⚠️ Test double only                  | An in-process stand-in returns order ids. **No call has been made to the real Razorpay API**             |
| Razorpay Checkout modal / real test-mode payment                                                                 | ❌ Not tested                        | Needs Razorpay test keys (BUSINESS_INFO #7)                                                              |
| Real webhook delivery from Razorpay's servers                                                                    | ❌ Not tested                        | Needs keys and a deployed function URL                                                                   |
| Live payments                                                                                                    | ❌ Not tested; must not be simulated | —                                                                                                        |

### Running a real test-mode payment (once keys exist)

1. `supabase secrets set RAZORPAY_KEY_ID=rzp_test_… RAZORPAY_KEY_SECRET=… RAZORPAY_WEBHOOK_SECRET=… ORDER_TOKEN_SECRET=…`
2. Set `PUBLIC_RAZORPAY_KEY_ID=rzp_test_…` for the site and redeploy.
3. Add the webhook in the Razorpay dashboard (test mode) as above.
4. Pay with a Razorpay test card or UPI test id. Expect the confirmation page to show "Payment received — confirming" and then "Payment confirmed" once the webhook arrives.
5. Check `webhook_events`, `payments` and `order_events` for the order.

## Invoices

Invoice generation (HTML/PDF) is **deferred**, as planned, until the legal entity and GSTIN are confirmed (BUSINESS_INFO #3). Each order already stores everything an invoice needs: line HSN codes, rates, per-line tax and the tax breakdown.
