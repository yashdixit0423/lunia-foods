import { defineMiddleware, sequence } from 'astro:middleware';
import { createRequestClient } from '@/lib/supabase/ssr';
import { isIndexable } from '@/lib/site/indexing';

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

// Security headers (PLAN Phase 6.5). The Content-Security-Policy itself (with per-page
// script hashes) comes from Astro's `security.csp` in astro.config.mjs.
const SECURITY_HEADERS: Record<string, string> = {
  'strict-transport-security': 'max-age=63072000; includeSubDomains',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'x-frame-options': 'DENY',
  'cross-origin-opener-policy': 'same-origin-allow-popups', // Razorpay UPI/netbanking popups
  'permissions-policy':
    'camera=(), microphone=(), geolocation=(), usb=(), browsing-topics=(), payment=(self "https://api.razorpay.com" "https://checkout.razorpay.com")',
};

const security = defineMiddleware(async (context, next) => {
  const response = await next();
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
    if (!response.headers.has(k)) response.headers.set(k, v);
  }
  const path = context.url.pathname;
  if (!isIndexable() || PRIVATE.some((re) => re.test(path))) {
    response.headers.set('x-robots-tag', 'noindex, nofollow');
  }
  return response;
});

export const onRequest = sequence(security, auth, cache);
