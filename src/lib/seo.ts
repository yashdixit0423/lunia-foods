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

export function websiteJsonLd(site: URL | undefined): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: SITE_NAME,
    url: absoluteUrl('/', site),
    inLanguage: 'en-IN',
    potentialAction: {
      '@type': 'SearchAction',
      target: {
        '@type': 'EntryPoint',
        urlTemplate: `${absoluteUrl('/shop', site)}?q={search_term_string}`,
      },
      'query-input': 'required name=search_term_string',
    },
  };
}

/** ISO 8601 duration for whole minutes (schema.org prepTime/cookTime). */
export function isoMinutes(min: number): string {
  return `PT${Math.max(0, Math.round(min))}M`;
}

export interface RecipeLdInput {
  url: string;
  name: string;
  description: string | null;
  image: string | null;
  prepMinutes: number | null;
  cookMinutes: number | null;
  servings: number | null;
  ingredients: string[];
  steps: string[];
  datePublished: string | null;
}

/** Recipe JSON-LD from published recipe fields only (no ratings, nutrition or times we don't have). */
export function recipeJsonLd(r: RecipeLdInput): Record<string, unknown> {
  const total = (r.prepMinutes ?? 0) + (r.cookMinutes ?? 0);
  return {
    '@context': 'https://schema.org',
    '@type': 'Recipe',
    name: r.name,
    url: r.url,
    author: { '@type': 'Organization', name: SITE_NAME },
    ...(r.description ? { description: r.description } : {}),
    ...(r.image ? { image: [r.image] } : {}),
    ...(r.prepMinutes != null ? { prepTime: isoMinutes(r.prepMinutes) } : {}),
    ...(r.cookMinutes != null ? { cookTime: isoMinutes(r.cookMinutes) } : {}),
    ...(r.prepMinutes != null && r.cookMinutes != null ? { totalTime: isoMinutes(total) } : {}),
    ...(r.servings != null ? { recipeYield: `${r.servings} servings` } : {}),
    ...(r.datePublished ? { datePublished: r.datePublished.slice(0, 10) } : {}),
    recipeIngredient: r.ingredients,
    recipeInstructions: r.steps.map((text) => ({ '@type': 'HowToStep', text })),
  };
}

export interface SitemapEntry {
  path: string;
  lastmod?: string | null;
}

/** Paths that must never be indexed or listed (private, transactional or admin). */
export const PRIVATE_PATHS = [
  '/admin',
  '/account',
  '/cart',
  '/checkout',
  '/order-confirmation',
  '/track-order',
  '/api',
];

const xmlEscape = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function sitemapXml(entries: SitemapEntry[], site: URL | undefined): string {
  const seen = new Set<string>();
  const urls = entries
    .filter((e) => !PRIVATE_PATHS.some((p) => e.path === p || e.path.startsWith(`${p}/`)))
    .filter((e) => (seen.has(e.path) ? false : (seen.add(e.path), true)))
    .map((e) => {
      const lastmod = e.lastmod ? `<lastmod>${e.lastmod.slice(0, 10)}</lastmod>` : '';
      return `  <url><loc>${xmlEscape(absoluteUrl(e.path, site))}</loc>${lastmod}</url>`;
    });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;
}

/** robots.txt. Non-production hosts are disallowed entirely so previews never get indexed. */
export function robotsTxt(site: URL | undefined, production: boolean): string {
  if (!production) return 'User-agent: *\nDisallow: /\n';
  return [
    'User-agent: *',
    ...PRIVATE_PATHS.map((p) => `Disallow: ${p}`),
    '',
    `Sitemap: ${absoluteUrl('/sitemap.xml', site)}`,
    '',
  ].join('\n');
}
