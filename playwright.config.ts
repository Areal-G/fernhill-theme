import { defineConfig } from '@playwright/test';

// The tests get their own port, so they never reuse a preview server that serves an older build.
// E2E_PORT lets several checkouts run their tests side by side.
const PORT = Number(process.env.E2E_PORT ?? 4319);

export default defineConfig({
  testDir: 'tests',
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://127.0.0.1:${String(PORT)}`,
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'desktop',
      testMatch: 'e2e/**/*.spec.ts',
      use: { browserName: 'chromium', viewport: { width: 1440, height: 900 } },
    },
    {
      name: 'phone',
      testMatch: 'e2e/**/*.spec.ts',
      use: { browserName: 'chromium', viewport: { width: 390, height: 844 }, hasTouch: true },
    },
    {
      name: 'screenshots',
      testMatch: 'screenshots/**/*.spec.ts',
      use: { browserName: 'chromium' },
    },
  ],
  webServer: {
    command: 'npm run preview:build && npm run preview:serve',
    url: `http://127.0.0.1:${String(PORT)}/404`,
    env: { PREVIEW_PORT: String(PORT) },
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
