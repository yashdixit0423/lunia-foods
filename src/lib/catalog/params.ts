import { rupeesToPaise } from '@/lib/money';
import { SORTS, type CatalogQuery, type Sort } from './constants';

/** Parse /shop query params into a validated CatalogQuery. Bad values are dropped, never trusted. */
export function parseShopParams(
  params: URLSearchParams,
): CatalogQuery & { raw: Record<string, string> } {
  const raw: Record<string, string> = {};
  const q = params.get('q')?.trim().slice(0, 80) || undefined;
  if (q) raw.q = q;

  const category = params.get('category')?.trim();
  const validCategory =
    category && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(category) ? category : undefined;
  if (validCategory) raw.category = validCategory;

  const money = (key: 'min' | 'max') => {
    const v = params.get(key)?.trim();
    if (!v) return undefined;
    try {
      const paise = rupeesToPaise(v);
      raw[key] = v;
      return paise;
    } catch {
      return undefined;
    }
  };
  let minPaise = money('min');
  let maxPaise = money('max');
  if (minPaise != null && maxPaise != null && minPaise > maxPaise)
    [minPaise, maxPaise] = [maxPaise, minPaise];

  const inStock = params.get('stock') === '1';
  if (inStock) raw.stock = '1';

  const sortParam = params.get('sort') as Sort | null;
  const sort =
    sortParam && (SORTS as readonly string[]).includes(sortParam) ? sortParam : 'featured';
  if (sort !== 'featured') raw.sort = sort;

  const pageNum = Number(params.get('page'));
  const page = Number.isInteger(pageNum) && pageNum > 1 && pageNum < 10_000 ? pageNum : 1;

  return { q, category: validCategory, minPaise, maxPaise, inStock, sort, page, raw };
}

export function shopHref(
  raw: Record<string, string>,
  overrides: Record<string, string | null> = {},
): string {
  const p = new URLSearchParams({ ...raw });
  for (const [k, v] of Object.entries(overrides)) {
    if (v === null || v === '') p.delete(k);
    else p.set(k, v);
  }
  if (p.get('page') === '1') p.delete('page');
  const qs = p.toString();
  return qs ? `/shop?${qs}` : '/shop';
}
