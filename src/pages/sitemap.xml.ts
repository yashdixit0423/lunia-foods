import type { APIRoute } from 'astro';
import { sitemapXml, type SitemapEntry } from '@/lib/seo';
import { getAnonServerClient } from '@/lib/supabase/server-anon';

const STATIC: SitemapEntry[] = [
  { path: '/' },
  { path: '/shop' },
  { path: '/our-story' },
  { path: '/contact' },
];

/**
 * Published products, active categories, published recipes and policy pages, plus static pages.
 * Reads with the anon key, so RLS guarantees nothing unpublished can leak in.
 */
export const GET: APIRoute = async ({ site }) => {
  const db = getAnonServerClient();
  const entries = [...STATIC];
  if (db) {
    const [products, categories, recipes, policies] = await Promise.all([
      db
        .from('products')
        .select('slug, updated_at')
        .eq('status', 'published')
        .eq('data_verified', true),
      db.from('categories').select('slug, updated_at').eq('is_active', true),
      db.from('recipes').select('slug, updated_at').eq('status', 'published'),
      db.from('policy_pages').select('slug, updated_at').eq('status', 'published'),
    ]);
    for (const [prefix, res] of [
      ['/product/', products],
      ['/category/', categories],
      ['/recipes/', recipes],
      ['/policies/', policies],
    ] as const) {
      if (res.error) console.error('[sitemap]', prefix, res.error.message);
      for (const r of res.data ?? [])
        entries.push({ path: `${prefix}${r.slug}`, lastmod: r.updated_at });
    }
  }
  return new Response(sitemapXml(entries, site), {
    headers: {
      'content-type': 'application/xml; charset=utf-8',
      'cache-control': 'public, max-age=0, s-maxage=3600, stale-while-revalidate=86400',
    },
  });
};
