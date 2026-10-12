import type { APIRoute } from 'astro';
import { json } from '@/lib/http';
import { formatINR } from '@/lib/money';
import { isCatalogPreview } from '@/lib/catalog/preview';
import { searchCatalog } from '@/lib/catalog/queries';

export const prerender = false;

/** Header suggestions: at most 5 published products (drafts only in local preview). */
export const GET: APIRoute = async ({ url, site }) => {
  const q = url.searchParams.get('q')?.trim().slice(0, 80) ?? '';
  if (q.length < 2) return json({ items: [] });
  const preview = isCatalogPreview(site, url);
  const { items, ok } = await searchCatalog({ q, pageSize: 5 }, preview);
  if (!ok) return json({ items: [], error: 'unavailable' }, 503);
  return new Response(
    JSON.stringify({
      items: items.map((i) => ({
        slug: i.slug,
        name: i.name,
        brand: i.brandName,
        price: i.minPricePaise != null ? formatINR(i.minPricePaise) : null,
        from: i.minPricePaise !== i.maxPricePaise,
        image: i.image?.src ?? null,
        devSeed: i.devSeed,
      })),
    }),
    {
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': preview ? 'no-store' : 'public, max-age=0, s-maxage=60',
      },
    },
  );
};
