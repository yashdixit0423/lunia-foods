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
