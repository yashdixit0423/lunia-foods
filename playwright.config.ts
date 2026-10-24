import { defineConfig, devices } from '@playwright/test';

// Dedicated port so E2E never reuses a dev server with different settings.
const PORT = 4330;

export default defineConfig({
  testDir: 'tests/e2e',
  // Published, verified fixture products in the LOCAL Supabase (refuses remote projects).
  globalSetup: './tests/e2e/global-setup.ts',
  globalTeardown: './tests/e2e/global-teardown.ts',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'on-first-retry',
    // The E2E build has test analytics IDs (below), so the consent banner is live. Every
    // context starts with "declined" so it never covers controls; phase6 tests clear it.
    storageState: {
      cookies: [],
      origins: [
        {
          origin: `http://localhost:${PORT}`,
          localStorage: [{ name: 'lf-consent-v1', value: 'denied' }],
        },
      ],
    },
  },
  projects: [
    { name: 'mobile', use: { ...devices['Pixel 7'] }, testIgnore: /\.serial\.spec\.ts$/ },
    { name: 'desktop', use: { ...devices['Desktop Chrome'] }, testIgnore: /\.serial\.spec\.ts$/ },
    // Tests that change shared settings run alone, after everything else.
    {
      name: 'serial-settings',
      use: { ...devices['Desktop Chrome'] },
      testMatch: /\.serial\.spec\.ts$/,
      testIgnore: /order-badges\.serial\.spec\.ts$/,
      dependencies: ['mobile', 'desktop'],
      fullyParallel: false,
    },
    // Global order counts: must not overlap with ANY test that creates orders. Serial files still
    // run in parallel workers, so this gets its own project that starts after everything else.
    {
      name: 'serial-counts',
      use: { ...devices['Desktop Chrome'] },
      testMatch: /order-badges\.serial\.spec\.ts$/,
      dependencies: ['serial-settings'],
      fullyParallel: false,
    },
  ],
  webServer: {
    // --ignore-lock: Astro 7 otherwise defers to (or becomes) a background preview daemon.
    command: `npm run build && npm run preview -- --port ${PORT} --ignore-lock`,
    port: PORT,
    // Astro's CSRF origin check compares against `site`, so build for this origin.
    env: {
      PUBLIC_SITE_URL: `http://localhost:${PORT}`,
      CATALOG_PREVIEW: 'off',
      // Fake IDs: requests to Google/Meta are intercepted in tests and never reach them.
      PUBLIC_GA4_ID: 'G-E2ETEST000',
      PUBLIC_META_PIXEL_ID: '100000000000001',
    },
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
