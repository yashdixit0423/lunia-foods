import { fallbackVariant, getImage, srcset, type ImageSlug } from '@/lib/images';
import images from '@/data/images.json';
import { getPublicSupabaseConfig } from '@/lib/supabase/config';

export interface ResolvedImage {
  src: string;
  avifSrcset?: string;
  webpSrcset?: string;
  width: number;
  height: number;
  alt: string;
}

/**
 * product_images.path / categories.image_path is either `local:<slug>` (a bundled
 * responsive image) or a path in the `product-images` storage bucket.
 */
export function resolveImage(
  path: string | null | undefined,
  alt: string | null | undefined,
  dims?: { width?: number | null; height?: number | null },
): ResolvedImage | null {
  if (!path) return null;
  if (path.startsWith('local:')) {
    const slug = path.slice('local:'.length);
    if (!(slug in images)) return null;
    const entry = getImage(slug as ImageSlug);
    return {
      src: fallbackVariant(entry).webp,
      avifSrcset: srcset(entry, 'avif'),
      webpSrcset: srcset(entry, 'webp'),
      width: entry.width,
      height: entry.height,
      alt: alt ?? '',
    };
  }
  const config = getPublicSupabaseConfig();
  if (!config) return null;
  return {
    src: `${config.url}/storage/v1/object/public/product-images/${path.split('/').map(encodeURIComponent).join('/')}`,
    width: dims?.width ?? 1200,
    height: dims?.height ?? 1200,
    alt: alt ?? '',
  };
}
