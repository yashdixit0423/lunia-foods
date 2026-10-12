import type { APIRoute } from 'astro';
import { robotsTxt } from '@/lib/seo';
import { isIndexable } from '@/lib/site/indexing';

export const GET: APIRoute = ({ site }) =>
  new Response(robotsTxt(site, isIndexable()), {
    headers: {
      'content-type': 'text/plain; charset=utf-8',
      'cache-control': 'public, max-age=3600',
    },
  });
