import images from '@/data/images.json';

export type ImageSlug = keyof typeof images;
export type ImageEntry = (typeof images)[ImageSlug];

export function getImage(slug: ImageSlug): ImageEntry {
  return images[slug];
}

export function srcset(entry: ImageEntry, format: 'avif' | 'webp'): string {
  return entry.variants.map((v) => `${v[format]} ${v.width}w`).join(', ');
}

/** Default <img src>: the variant closest to 768px. */
export function fallbackVariant(entry: ImageEntry): ImageEntry['variants'][number] {
  const sorted = [...entry.variants].sort(
    (a, b) => Math.abs(a.width - 768) - Math.abs(b.width - 768),
  );
  const v = sorted[0];
  if (!v) throw new Error('image has no variants');
  return v;
}

/** `sizes` for the hero range photo; shared with the LCP preload so they always match. */
export const HERO_IMAGE_SIZES = '(min-width: 1440px) 660px, (min-width: 1024px) 46vw, 92vw';
