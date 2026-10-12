// @ts-check
import { defineConfig, envField } from 'astro/config';
import node from '@astrojs/node';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';

// Public pages are server-rendered on demand (PLAN §2.1) so admin edits show up
// without a rebuild. The Node adapter runs locally and in any Node host; the
// final host (Vercel vs Cloudflare, PLAN §8.5) is still open and swapping the
// adapter is a config-only change.
export default defineConfig({
  site: process.env.PUBLIC_SITE_URL ?? 'http://localhost:4321',
  output: 'server',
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
