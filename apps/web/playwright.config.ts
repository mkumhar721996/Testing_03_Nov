import { defineConfig } from '@playwright/test'

// A test run gives each suite its own port; locally the default applies.
const port = Number(process.env.WEB_PORT ?? 4173)

export default defineConfig({
  testDir: './e2e',
  // A failed test is reported, never re-run automatically.
  retries: 0,
  use: { baseURL: `http://localhost:${port}` },
  webServer: {
    command: `pnpm build && pnpm preview --port ${port} --strictPort`,
    url: `http://localhost:${port}`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
})
