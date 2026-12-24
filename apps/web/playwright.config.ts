import { defineConfig } from '@playwright/test'

// A test run gives each suite its own port; locally the default applies.
const port = Number(process.env.WEB_PORT ?? 4173)

export default defineConfig({
  testDir: './e2e',
  reporter: [['list'], ['json', { outputFile: 'test-results/report.json' }]],
  // A failed test is reported, never re-run automatically.
  retries: 0,
  use: {
    baseURL: `http://localhost:${port}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: `pnpm build && pnpm preview --port ${port} --strictPort`,
    url: `http://localhost:${port}`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
})
