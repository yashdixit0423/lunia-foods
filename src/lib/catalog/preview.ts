import { CATALOG_PREVIEW } from 'astro:env/server';

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

/**
 * Preview mode shows draft, unverified seed products so the catalogue can be
 * developed before real data exists. It only works under `astro dev` on localhost, and
 * every previewed item carries the dev-seed label (DevSeedBadge) in the UI.
 */
export function isCatalogPreview(site: URL | undefined, requestUrl: URL): boolean {
  // Development server only: production builds compile this to `return false`, whatever
  // CATALOG_PREVIEW or the Host header says.
  if (!import.meta.env.DEV) return false;
  if (CATALOG_PREVIEW !== 'unverified') return false;
  return LOCAL_HOSTS.has(requestUrl.hostname) && (!site || LOCAL_HOSTS.has(site.hostname));
}
