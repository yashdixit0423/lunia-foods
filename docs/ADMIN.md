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

## The "Orders" badge

The number next to **Orders** (sidebar, Dashboard, Orders page) counts **open orders**: payment confirmed
(paid online, or cash on delivery placed) and not yet delivered, returned, cancelled or refunded. Shipped
orders stay open until they're marked delivered. It is exactly the **Open** tab on the Orders page (the
same database rule, `is_open`), and the page heading shows "N total · N open". Staff and admins both see
it. It updates every 60 seconds, when you come back to the tab, and straight away after you change an
order's status. If it can't load, it's simply hidden. 1000 or more shows as "999+".

Customers see their own badge on **Account → Orders**: all orders placed while signed in, the same list
as that page.

## Adding images to a description

"About this product" is built from **blocks** (Products → edit a product):

1. **+ Add text** adds a text block. It supports **bold**, _italic_, lists and links, and shows a live
   preview next to the box. Raw HTML is removed.
2. **+ Add image** adds an image block (save a new product once first, so it has a folder). Choose a JPEG,
   PNG, WebP or AVIF up to 5 MB. The browser shrinks it to at most 1600 px wide and saves it as WebP, with
   a progress bar while it uploads.
3. Every image needs **alt text**: 5–200 characters describing what it shows. A caption is optional.
   **Full width** spans the text column; **Inset** sits beside the text on larger screens and goes full
   width on phones.
4. Use **↑ Up / ↓ Down** to reorder and **Remove** to delete (it asks first). **Preview** shows the
   section as the product page will. Nothing is published until you **Save product**.

Limits: 20 blocks, 8 images. Description images appear only in this section, never in the product
gallery, the share image or search-engine data; the gallery ("Images" card) still controls those.

Removed or replaced images are deleted from storage when you save. Uploads from an edit you leave without
saving are deleted when you leave. If any are left behind (for example after a browser crash), the editor
lists them under **"… uploaded description images aren't used"** with a **Delete unused images** button.

## Reports

All figures come from paid orders in the chosen period (open "How these figures are calculated" on the page):

- Gross sales = item totals before discounts.
- Net revenue = gross − coupon discounts − recorded refunds. Delivery and GST are shown separately.

CSV export escapes cells that start with `= + - @` so spreadsheets can't run them as formulas.
