import { defineConfig } from '@playwright/test';

// The public demo as a visitor gets it: npm run demo:build, served with its _redirects (tools/demo/serve.ts).
// It runs on the port after E2E_PORT, so it never meets the preview server of the main config.
const PORT = Number(process.env.E2E_PORT ?? 4319) + 1;

export default defineConfig({
  testDir: 'tests/demo',
  outputDir: 'test-results/demo',
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never', outputFolder: 'playwright-report/demo' }]] : 'list',
  use: {
    baseURL: `http://127.0.0.1:${String(PORT)}`,
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'demo-desktop',
      use: { browserName: 'chromium', viewport: { width: 1440, height: 900 } },
    },
    {
      name: 'demo-phone',
      use: { browserName: 'chromium', viewport: { width: 390, height: 844 }, hasTouch: true },
    },
  ],
  webServer: {
    command: 'npm run demo:build && npm run demo:serve',
    url: `http://127.0.0.1:${String(PORT)}/404`,
    env: { DEMO_PORT: String(PORT) },
    reuseExistingServer: false,
    // The build renders about a hundred pages first, which takes a minute or more on a slow machine.
    timeout: 300_000,
  },
});
