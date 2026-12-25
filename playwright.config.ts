import { defineConfig, devices } from '@playwright/test'

import kit from './kit.config'

// Locally the browser tests start `nuxt dev` on 3010 (so it coexists with `pnpm dev` on 3000); CI serves the
// production build. The specs that sign in need a seeded local database.
export default defineConfig({
  testDir: './e2e',
  workers: process.env.CI ? 2 : 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  expect: { timeout: 15_000 },
  use: {
    baseURL: new URL(kit.serve.e2e.url).origin,
    trace: 'retain-on-failure',
  },
  projects: [
    // strip:data
    { name: 'setup', testMatch: /global\.setup\.ts/ },
    // /strip:data
    {
      // Public smoke — no saved session.
      name: 'chromium',
      testMatch: /\/(smoke|public)\.spec\.ts$/, // not prod-smoke: that one checks production
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'a11y',
      testMatch: /a11y\.spec\.ts/,
      use: {
        ...devices['Desktop Chrome'],
        // strip:data
        storageState: 'e2e/.auth.json',
        // /strip:data
      },
      // strip:data
      dependencies: ['setup'],
      // /strip:data
    },
    // strip:data
    {
      // Authenticated feature flows using the saved admin (Acme) session.
      name: 'app',
      testMatch: /(feedback|notes|mfa|sessions|prefs|layout|api-keys|account|register)\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], storageState: 'e2e/.auth.json' },
      dependencies: ['setup'],
    },
    {
      // Tenant isolation logs in as a *different* tenant (Globex) itself, so it
      // runs with no saved session (a saved one would redirect /login away).
      name: 'isolation',
      testMatch: /tenant-isolation\.spec\.ts/,
      use: { ...devices['Desktop Chrome'] },
    },
    // Random walks find things, but not the same things every day: run them with `pnpm monkey`, not before a merge.
    ...(process.env.MONKEY
      ? [{ name: 'monkey', testMatch: /monkey\.spec\.ts/, use: { ...devices['Desktop Chrome'] } }]
      : []),
    // /strip:data
    // strip:data
    // README/design screenshots into docs/screenshots/. Opt-in via `pnpm
    // screenshots` (sets SCREENSHOTS) so a bare `pnpm test:e2e` never
    // regenerates PNGs and dirties the working tree.
    ...(process.env.SCREENSHOTS
      ? [
          {
            name: 'screenshots',
            testMatch: /screenshots\.spec\.ts/,
            // 1080p, not Desktop Chrome's 1280x720 — a README screenshot is read
            // at the size people actually run the app, and 720p crops the right
            // third off every wide layout.
            use: {
              ...devices['Desktop Chrome'],
              viewport: { width: 1920, height: 1080 },
              storageState: 'e2e/.auth.json',
            },
            dependencies: ['setup'],
          },
        ]
      : []),
    // /strip:data
  ],
  webServer: {
    // Screenshots always run against the production build, never `nuxt dev`: dev
    // floats the devtools badge over the page (it lands mid-shot and ends up in
    // the README) and serves unoptimised assets, so the captures wouldn't match
    // what a user actually sees. `pnpm screenshots` builds first.
    command:
      process.env.CI || process.env.SCREENSHOTS
        ? 'node .output/server/index.mjs'
        : 'pnpm dev --port 3010',
    // Dev compiles routes on first hit; warm /login to pre-compile the heaviest.
    url: kit.serve.e2e.url,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: kit.serve.e2e.env,
  },
})
