# Admin guide

The admin is a React app at `/admin`. It is `noindex` and `no-store`, and it is never linked from the storefront.
Sign-in uses Supabase email + password. There is no sign-up: accounts are given a role from the command line.

## Giving someone access

```bash
node scripts/grant-admin.mjs owner@example.com                    # existing account → admin
node scripts/grant-admin.mjs packer@example.com --role staff      # staff
node scripts/grant-admin.mjs someone@example.com --revoke         # remove all admin roles
node scripts/grant-admin.mjs new@example.com --create --password-file ./pw.txt   # create + grant
```

The script uses the service-role key from `.env` / `.env.local` and never prints passwords. Create the password
file with `chmod 600` and delete it afterwards.

Locally, a database reset (`npx supabase db reset`) removes every account. Re-create the demo admin with
`node scripts/grant-admin.mjs admin@lunia.local --create --password-file .admin-demo-credentials`. That file is
git-ignored.

## Roles

| Area                                                          | Staff | Admin |
| ------------------------------------------------------------- | ----- | ----- |
| Dashboard, orders, reports, enquiries                         | ✅    | ✅    |
| Fulfilment (processing → packed → shipped → delivered), notes | ✅    | ✅    |
| Cancel order, record refund, mark COD cash received           | ❌    | ✅    |
| Products, categories, coupons, delivery zones                 | ❌    | ✅    |
| Reviews, site content & settings, policy pages, recipes       | ❌    | ✅    |
| Audit log                                                     | ❌    | ✅    |

The database enforces every one of these (RLS plus `require_staff()` / `require_admin()` inside each RPC).
The hidden menu items are a convenience, not the security boundary.

## Rules built into the screens

- **Publishing needs verified data.** A product can only be `published` once "Data verified" is ticked
  (enforced in the database). Use it only after the owner has confirmed the price, MRP, pack size, ingredients
  and claims. Prices are entered in rupees and stored as integer paise. MRP must be ≥ price.
- **Stock can't drop below what open orders have reserved** (`stock_below_reserved`).
- **Product images need alt text.** They upload to the `product-images` storage bucket, admin write only.
- **Policy pages can't be published while `[To be confirmed]` placeholders remain.**
- **Reviews:** only approved reviews appear on the site. The admin can't write or edit review text.
- **Marking an order paid offline** is COD only, admin only, needs a reason (≥ 5 characters) and is audited.
  Online payments are only ever marked paid by Razorpay verification or the webhook.
- **Refunds are recorded, not executed.** "Record refund" logs a refund made in the Razorpay dashboard. It does
  not move money.
- **Audit log:** every admin change to orders, products, variants, categories, coupons, zones, settings,
  policies, recipes, reviews and roles stores the actor, time, and before/after values.

## Reports

All figures come from paid orders in the chosen period (open "How these figures are calculated" on the page):

- Gross sales = item totals before discounts.
- Net revenue = gross − coupon discounts − recorded refunds. Delivery and GST are shown separately.

CSV export escapes cells that start with `= + - @` so spreadsheets can't run them as formulas.
