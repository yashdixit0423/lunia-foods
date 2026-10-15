import { PUBLIC_SUPABASE_ANON_KEY, PUBLIC_SUPABASE_URL } from 'astro:env/client';
import images from '@/data/images.json';
import {
  ACCEPTED_IMAGE_TYPES,
  MAX_IMAGE_BYTES,
  MAX_IMAGE_WIDTH,
  WEBP_QUALITY,
} from '@/lib/catalog/description-blocks';
import { sb } from './supabase';

export const BUCKET = 'product-images';

const encodePath = (path: string) => path.split('/').map(encodeURIComponent).join('/');

/** Public URL of a file in product-images (or a bundled `local:` image). */
export function imageUrl(path: string): string {
  if (path.startsWith('local:')) {
    const entry = (images as Record<string, { variants: { webp: string }[] }>)[path.slice(6)];
    return entry?.variants[0]?.webp ?? '';
  }
  return `${PUBLIC_SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${encodePath(path)}`;
}

/** Plain-language problem with a chosen file, or null when it's acceptable. */
export function checkImageFile(file: File): string | null {
  if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) return 'Use a JPEG, PNG, WebP or AVIF image.';
  if (file.size > MAX_IMAGE_BYTES) return 'Images must be 5 MB or smaller.';
  return null;
}

export interface PreparedImage {
  blob: Blob;
  width: number;
  height: number;
  ext: 'webp' | 'jpg';
}

/**
 * Resize in the browser to at most 1600 px wide and encode as WebP (~0.82). Browsers that
 * can't encode WebP (older Safari) fall back to JPEG; the database accepts .webp or .jpg.
 */
export async function prepareImage(file: File): Promise<PreparedImage> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, MAX_IMAGE_WIDTH / bitmap.width);
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser can’t process images. Try Chrome, Edge or Firefox.');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const encode = (type: string, quality: number) =>
    new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
  const webp = await encode('image/webp', WEBP_QUALITY);
  if (webp?.type === 'image/webp') return { blob: webp, width, height, ext: 'webp' };
  const jpeg = await encode('image/jpeg', 0.85);
  if (!jpeg) throw new Error('Couldn’t convert this image. Try another file.');
  return { blob: jpeg, width, height, ext: 'jpg' };
}

/**
 * Upload with progress (supabase-js has no progress events, so this talks to the Storage REST
 * API directly, as the signed-in admin; storage RLS still decides).
 */
export async function uploadWithProgress(
  path: string,
  blob: Blob,
  onProgress: (fraction: number) => void,
): Promise<void> {
  const { data } = await sb().auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('Your session has expired. Sign in again.');
  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${PUBLIC_SUPABASE_URL}/storage/v1/object/${BUCKET}/${encodePath(path)}`);
    xhr.setRequestHeader('authorization', `Bearer ${token}`);
    xhr.setRequestHeader('apikey', PUBLIC_SUPABASE_ANON_KEY ?? '');
    xhr.setRequestHeader('x-upsert', 'false');
    xhr.setRequestHeader('cache-control', 'max-age=31536000');
    xhr.setRequestHeader('content-type', blob.type);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) return resolve();
      let message = `Upload failed (${xhr.status}).`;
      try {
        const body = JSON.parse(xhr.responseText) as { message?: string; error?: string };
        message = `Upload failed: ${body.message ?? body.error ?? xhr.statusText}`;
      } catch {
        /* keep the status message */
      }
      reject(new Error(message));
    };
    xhr.onerror = () => reject(new Error('Upload failed: network error. Check your connection.'));
    xhr.send(blob);
  });
  onProgress(1);
}

export async function removeFiles(paths: string[]): Promise<void> {
  if (!paths.length) return;
  const { error } = await sb().storage.from(BUCKET).remove(paths);
  if (error) throw error;
}

/**
 * Best-effort delete that survives the page closing (keepalive). Used when an edit is
 * abandoned; anything it misses shows up under "Unused images" for manual clean-up.
 */
export function removeFilesOnExit(paths: string[], token: string | undefined): void {
  if (!paths.length || !token) return;
  void fetch(`${PUBLIC_SUPABASE_URL}/storage/v1/object/${BUCKET}`, {
    method: 'DELETE',
    keepalive: true,
    headers: {
      authorization: `Bearer ${token}`,
      apikey: PUBLIC_SUPABASE_ANON_KEY ?? '',
      'content-type': 'application/json',
    },
    body: JSON.stringify({ prefixes: paths }),
  }).catch(() => {});
}
