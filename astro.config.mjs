// @ts-check
import { defineConfig, envField } from 'astro/config';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';

// Hosting adapter (Vercel vs Cloudflare) is an open decision (PLAN.md §8.5).
// Until it is chosen the site builds as static output; on-demand SSR routes
// arrive with the adapter in Phase 1/2.
export default defineConfig({
  site: process.env.PUBLIC_SITE_URL ?? 'http://localhost:4321',
  integrations: [react()],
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
    },
  },
});
