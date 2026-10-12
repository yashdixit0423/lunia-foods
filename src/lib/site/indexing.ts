import { SITE_INDEXABLE } from 'astro:env/server';

/**
 * Search engines may index this deployment only when SITE_INDEXABLE=true is set explicitly
 * (production on the real domain). Previews, staging and local runs stay out of search.
 */
export const isIndexable = (): boolean => SITE_INDEXABLE === true;
