# WhatsApp

Click-to-chat only: the site builds `https://wa.me/<number>?text=<message>` links. Nothing is sent
automatically and no WhatsApp API or account is involved.

## Current state: DEMO

| Setting (`site_settings.whatsapp`) | Value now         | Meaning                                                                                                                                                                 |
| ---------------------------------- | ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `phone`                            | `+91 90000 00000` | **Placeholder** chosen for client previews. It is not the business number                                                                                               |
| `demo`                             | `true`            | Clicking any WhatsApp button shows a "Demo mode" preview of the exact message instead of opening a chat with the placeholder number, which could belong to someone else |

## Going live

1. Set `phone` to the business WhatsApp number (any format: `98765 43210`, `+91 98765 43210`, `919876543210`).
2. Set `demo` to `false`.

No code change or redeploy is needed. Pages read settings on each request (CDN-cached for up to 5 minutes).
Until Phase 5 adds the admin screen, update it in Supabase Studio, or with SQL:

```sql
update site_settings set value = value || '{"phone":"+91 98765 43210","demo":false}' where key = 'whatsapp';
```

To hide WhatsApp everywhere, set `phone` to `""`. Every button, the floating button and the homepage banner disappear, and the
contact form remains.

## Where it appears

| Place                                                             | Context (analytics) | Message                                                                                                  |
| ----------------------------------------------------------------- | ------------------- | -------------------------------------------------------------------------------------------------------- |
| Floating button (all pages except `/cart`, `/checkout`, `/admin`) | `floating`          | `default_message`                                                                                        |
| Homepage banner                                                   | `banner`            | `default_message`                                                                                        |
| Product page + homepage featured panel                            | `product`           | `product_template`: product, **selected** pack size, page URL. Never a price or stock claim              |
| Bag page                                                          | `cart`              | `cart_template`: one line per item + "This is an enquiry, not a confirmed order; stock is not reserved." |
| Order confirmation                                                | `order`             | `order_template`: order reference + status only (no address, email or phone)                             |
| Contact page                                                      | `contact`           | `default_message`                                                                                        |

Templates accept only `{product} {variant} {url} {ref} {status} {items}`. Anything else is left as typed. Messages are
capped at 1,000 characters without splitting Devanagari or emoji, and control characters are stripped.

Every click pushes `{ event: 'whatsapp_click', context }` to `window.dataLayer`. It reaches GA4 in Phase 6, only after
analytics consent.
