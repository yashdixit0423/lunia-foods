export const SITE_NAME = 'Lunia Foods';

export function pageTitle(title?: string): string {
  if (!title || title === SITE_NAME) return `${SITE_NAME} — Everyday goodness, rooted in tradition`;
  return `${title} · ${SITE_NAME}`;
}

export function absoluteUrl(path: string, site: URL | undefined): string {
  return new URL(path, site ?? 'http://localhost:4321').toString();
}

/** Organization JSON-LD. Only verified facts: legal/contact fields are added when present. */
export function organizationJsonLd(
  site: URL | undefined,
  business: { legal_name: string; email: string; phone: string },
  sameAs: string[],
): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: SITE_NAME,
    url: absoluteUrl('/', site),
    logo: absoluteUrl('/icon-512.png', site),
    ...(business.legal_name ? { legalName: business.legal_name } : {}),
    ...(business.email ? { email: business.email } : {}),
    ...(business.phone ? { telephone: business.phone } : {}),
    ...(sameAs.length ? { sameAs } : {}),
  };
}

/** Serialise JSON-LD safely for a <script> tag. */
export function jsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

export interface ProductLdInput {
  url: string;
  name: string;
  description: string | null;
  brand: string | null;
  images: string[];
  variants: { sku: string; label: string; pricePaise: number; inStock: boolean }[];
  reviews: { rating: number }[];
}

/** schema.org decimal string for an INR amount stored in paise (e.g. 24950 → "249.50"). */
export function paiseToSchemaPrice(paise: number): string {
  return (paise / 100).toFixed(2);
}

/**
 * Product JSON-LD. Offers mirror the visible variant prices/availability exactly;
 * aggregateRating appears only when genuine approved reviews exist.
 */
export function productJsonLd(p: ProductLdInput): Record<string, unknown> {
  const offers = p.variants.map((v) => ({
    '@type': 'Offer',
    sku: v.sku,
    name: v.label,
    price: paiseToSchemaPrice(v.pricePaise),
    priceCurrency: 'INR',
    availability: v.inStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
    itemCondition: 'https://schema.org/NewCondition',
    url: p.url,
  }));
  const ratingCount = p.reviews.length;
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: p.name,
    url: p.url,
    ...(p.images.length ? { image: p.images } : {}),
    ...(p.description ? { description: p.description } : {}),
    ...(p.brand ? { brand: { '@type': 'Brand', name: p.brand } } : {}),
    ...(p.variants[0] ? { sku: p.variants[0].sku } : {}),
    offers: offers.length === 1 ? offers[0] : offers,
    ...(ratingCount > 0
      ? {
          aggregateRating: {
            '@type': 'AggregateRating',
            ratingValue: (p.reviews.reduce((s, r) => s + r.rating, 0) / ratingCount).toFixed(1),
            reviewCount: ratingCount,
          },
        }
      : {}),
  };
}

export function breadcrumbJsonLd(items: { name: string; url: string }[]): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((it, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: it.name,
      item: it.url,
    })),
  };
}
