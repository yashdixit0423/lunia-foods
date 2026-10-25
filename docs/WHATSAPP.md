# WhatsApp

Click-to-chat only: the site builds `https://wa.me/<number>?text=<message>` links. Nothing is sent
automatically and no WhatsApp API or account is involved.

## Current state: LIVE

Migration `20261025000009_prelaunch.sql` sets the business number and turns demo mode off:

| `site_settings.whatsapp` key | Value             | Notes                                                                        |
| ---------------------------- | ----------------- | ---------------------------------------------------------------------------- |
| `phone`                      | `+91 94241 30839` | Business number. Links use the wa.me form `919424130839`                     |
| `demo`                       | `false`           | Every WhatsApp button opens `https://wa.me/919424130839?text=…` in a new tab |

The number lives in the database, not in an environment variable, so it can be changed in **Admin → Site
content & settings → WhatsApp** without a rebuild. `PUBLIC_WHATSAPP_NUMBER` in `.env.example` is for
reference only; the app doesn't read it.

To preview messages without opening WhatsApp (e.g. for a demo), set `demo` back to `true` in the same
admin screen. Leave `phone` empty to hide every WhatsApp element (the contact form stays).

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
