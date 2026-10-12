// @ts-check
import { defineConfig, envField } from 'astro/config';
import node from '@astrojs/node';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';
import { loadEnv } from 'vite';
import { PREPAINT_HASH } from './src/lib/site/prepaint.mjs';

// Public env for build-time config (the CSP must name the Supabase origin).
const env = loadEnv(
  process.env.NODE_ENV === 'development' ? 'development' : 'production',
  process.cwd(),
  'PUBLIC_',
);
const supabaseOrigin = (() => {
  try {
    return env.PUBLIC_SUPABASE_URL ? new URL(env.PUBLIC_SUPABASE_URL).origin : '';
  } catch {
    return '';
  }
})();

// Content Security Policy (PLAN Phase 6.5). Astro adds sha256 hashes for every script it
// renders, so script-src needs no 'unsafe-inline'. Third parties: Razorpay Checkout, and
// GA4 / Meta Pixel (only ever loaded after consent). style-src keeps 'unsafe-inline' for
// style attributes (low risk; scripts are the XSS vector). On-demand pages get this as a
// Content-Security-Policy response header; HSTS and the other headers are in src/middleware.ts.
const RAZORPAY = ['https://checkout.razorpay.com', 'https://api.razorpay.com'];
const GA = [
  'https://www.googletagmanager.com',
  'https://*.google-analytics.com',
  'https://*.analytics.google.com',
];
const META = ['https://connect.facebook.net', 'https://www.facebook.com'];
/** @type {Exclude<NonNullable<import('astro').AstroUserConfig['security']>['csp'], boolean | undefined>} */
const csp = {
  directives: [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "font-src 'self'",
    `img-src 'self' data: blob: ${[supabaseOrigin, 'https://cdn.razorpay.com', ...GA, 'https://www.facebook.com'].filter(Boolean).join(' ')}`,
    `connect-src 'self' ${[supabaseOrigin, ...RAZORPAY, 'https://lumberjack.razorpay.com', ...GA, ...META].filter(Boolean).join(' ')}`,
    `frame-src ${RAZORPAY.join(' ')}`,
    "worker-src 'self' blob:",
    "manifest-src 'self'",
  ],
  scriptDirective: {
    hashes: [PREPAINT_HASH], // the one is:inline script (BaseLayout); Astro hashes the rest
    resources: [
      "'self'",
      'https://checkout.razorpay.com',
      'https://www.googletagmanager.com',
      'https://connect.facebook.net',
    ],
  },
  styleDirective: { resources: ["'self'", "'unsafe-inline'"] },
};

// Public pages are server-rendered on demand (PLAN §2.1) so admin edits show up
// without a rebuild. The Node adapter runs locally and in any Node host; the
// final host (Vercel vs Cloudflare, PLAN §8.5) is still open and swapping the
// adapter is a config-only change.
export default defineConfig({
  site: process.env.PUBLIC_SITE_URL ?? 'http://localhost:4321',
  output: 'server',
  security: { csp },
  // No code blocks on the site; Shiki's inline styles would also conflict with the CSP.
  markdown: { syntaxHighlight: false },
  adapter: node({ mode: 'standalone' }),
  integrations: [react()],
  // Inline page CSS: removes the render-blocking stylesheet request on first visit
  // (Lighthouse est. ~690 ms on simulated mobile). Pages are small enough for this.
  build: { inlineStylesheets: 'always' },
  vite: {
    plugins: [tailwindcss()],
  },
  env: {
    // Optional so the app builds and runs in "not configured" mode when .env is
    // absent; runtime code checks isSupabaseConfigured() before connecting.
    schema: {
      PUBLIC_SUPABASE_URL: envField.string({
        context: 'client',
        access: 'public',
        optional: true,
        url: true,
      }),
      PUBLIC_SUPABASE_ANON_KEY: envField.string({
        context: 'client',
        access: 'public',
        optional: true,
      }),
      SUPABASE_SERVICE_ROLE_KEY: envField.string({
        context: 'server',
        access: 'secret',
        optional: true,
      }),
      PUBLIC_RAZORPAY_KEY_ID: envField.string({
        context: 'client',
        access: 'public',
        optional: true,
      }),
      // Analytics (optional). Loaded only after visitor consent; see src/lib/analytics.ts.
      PUBLIC_GA4_ID: envField.string({ context: 'client', access: 'public', optional: true }),
      PUBLIC_META_PIXEL_ID: envField.string({
        context: 'client',
        access: 'public',
        optional: true,
      }),
      PUBLIC_GSC_VERIFICATION: envField.string({
        context: 'client',
        access: 'public',
        optional: true,
      }),
      // Production on the real domain only: allow search engines (robots.txt, X-Robots-Tag).
      SITE_INDEXABLE: envField.boolean({ context: 'server', access: 'secret', default: false }),
      // Local development only: show draft/unverified catalogue data, clearly labelled.
      // Ignored unless the site runs on localhost (see src/lib/catalog/preview.ts).
      CATALOG_PREVIEW: envField.enum({
        context: 'server',
        access: 'secret',
        values: ['off', 'unverified'],
        default: 'off',
      }),
    },
  },
});
