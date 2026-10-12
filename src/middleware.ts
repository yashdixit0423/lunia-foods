import { defineMiddleware } from 'astro:middleware';

// Cache policy (PLAN §2.1): public pages are CDN-cacheable for 5 minutes with
// long stale-while-revalidate; anything personal or transactional is never cached.
const PRIVATE = [
  /^\/cart/,
  /^\/checkout/,
  /^\/account/,
  /^\/admin/,
  /^\/order-confirmation/,
  /^\/track-order/,
  /^\/api\//,
];

export const onRequest = defineMiddleware(async (context, next) => {
  const response = await next();
  const path = context.url.pathname;
  if (response.headers.has('cache-control')) return response;

  const isHtml = (response.headers.get('content-type') ?? '').includes('text/html');
  if (PRIVATE.some((re) => re.test(path)) || !['GET', 'HEAD'].includes(context.request.method)) {
    response.headers.set('cache-control', 'private, no-store');
  } else if (isHtml && response.status === 200) {
    response.headers.set(
      'cache-control',
      'public, max-age=0, s-maxage=300, stale-while-revalidate=86400',
    );
  }
  return response;
});
