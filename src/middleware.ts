import { defineMiddleware, sequence } from 'astro:middleware';
import { createRequestClient } from '@/lib/supabase/ssr';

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
// Only these routes need the user's session; public pages stay cookie-free and cacheable.
const NEEDS_SESSION = [
  /^\/account/,
  /^\/checkout/,
  /^\/api\/checkout/,
  /^\/api\/account/,
  /^\/admin/,
];

const auth = defineMiddleware(async (context, next) => {
  context.locals.supabase = null;
  context.locals.user = null;
  if (NEEDS_SESSION.some((re) => re.test(context.url.pathname))) {
    const supabase = createRequestClient(context.request, context.cookies);
    context.locals.supabase = supabase;
    if (supabase) {
      // getUser() validates the JWT with the Auth server (getSession() alone would trust the cookie).
      const { data } = await supabase.auth.getUser();
      context.locals.user = data.user ?? null;
    }
  }
  return next();
});

const cache = defineMiddleware(async (context, next) => {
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

export const onRequest = sequence(auth, cache);
