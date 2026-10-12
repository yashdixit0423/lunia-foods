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
  },
  projects: [
    { name: 'mobile', use: { ...devices['Pixel 7'] }, testIgnore: /\.serial\.spec\.ts$/ },
    { name: 'desktop', use: { ...devices['Desktop Chrome'] }, testIgnore: /\.serial\.spec\.ts$/ },
    // Tests that change shared settings run alone, after everything else.
    {
      name: 'serial-settings',
      use: { ...devices['Desktop Chrome'] },
      testMatch: /\.serial\.spec\.ts$/,
      dependencies: ['mobile', 'desktop'],
      fullyParallel: false,
    },
  ],
  webServer: {
    // --ignore-lock: Astro 7 otherwise defers to (or becomes) a background preview daemon.
    command: `npm run build && npm run preview -- --port ${PORT} --ignore-lock`,
    port: PORT,
    // Astro's CSRF origin check compares against `site`, so build for this origin.
    env: { PUBLIC_SITE_URL: `http://localhost:${PORT}`, CATALOG_PREVIEW: 'off' },
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
