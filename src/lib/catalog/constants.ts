export const SORTS = ['featured', 'price_asc', 'price_desc', 'newest'] as const;
export type Sort = (typeof SORTS)[number];
export const PAGE_SIZE = 12;

export const SORT_LABELS: Record<Sort, string> = {
  featured: 'Featured',
  price_asc: 'Price: low to high',
  price_desc: 'Price: high to low',
  newest: 'Newest',
};

export interface CatalogQuery {
  q?: string | undefined;
  category?: string | undefined;
  minPaise?: number | undefined;
  maxPaise?: number | undefined;
  inStock?: boolean | undefined;
  sort?: Sort | undefined;
  page?: number | undefined;
  pageSize?: number | undefined;
}
