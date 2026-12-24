import { defineConfig } from '@playwright/test';

// A test run gives each suite its own port; locally the default applies.
const port = Number(process.env.API_PORT ?? 3100);

export default defineConfig({
  testDir: './test/e2e',
  // A failed test is reported, never re-run automatically.
  retries: 0,
  use: { baseURL: `http://localhost:${port}` },
  webServer: {
    command: 'pnpm build && pnpm start',
    url: `http://localhost:${port}/health`,
    env: { PORT: String(port), DATABASE_URL: process.env.DATABASE_URL ?? '' },
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
