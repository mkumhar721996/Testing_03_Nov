import { defineConfig } from '@playwright/test';

const port = 3100;

export default defineConfig({
  testDir: './test/e2e',
  reporter: [['list'], ['json', { outputFile: 'test-results/report.json' }]],
  retries: process.env.CI ? 2 : 0,
  use: {
    baseURL: `http://localhost:${port}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'pnpm build && pnpm start',
    url: `http://localhost:${port}/health`,
    env: { PORT: String(port) },
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
