import { CATALOG_PREVIEW } from 'astro:env/server';

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

/**
 * Preview mode shows draft, unverified DEV SEED products so the catalogue can be
 * developed before real data exists. It is refused anywhere but localhost, and
 * every previewed item is labelled "DEV SEED — NOT LIVE" in the UI.
 */
export function isCatalogPreview(site: URL | undefined, requestUrl: URL): boolean {
  if (CATALOG_PREVIEW !== 'unverified') return false;
  return LOCAL_HOSTS.has(requestUrl.hostname) && (!site || LOCAL_HOSTS.has(site.hostname));
}
