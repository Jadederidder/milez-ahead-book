import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: '.',
  testMatch: '*.spec.mjs',
  timeout: 30_000,
  fullyParallel: true,
  use: {
    baseURL: 'http://127.0.0.1:4391',
    browserName: 'chromium',
    timezoneId: process.env.PW_TZ || undefined,
    // CI: `npx playwright install chromium`. Locally you can point at any Chromium build.
    launchOptions: process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {},
  },
  // Static site: serve the repo root (parent of e2e/). No build, no network.
  webServer: { command: 'node static-server.mjs', port: 4391, reuseExistingServer: !process.env.CI },
})
