import { defineConfig } from '@playwright/test'
import { evidenceReporters, evidenceUse } from './src/evidence/evidenceOptions'

// A test run gives each suite its own port; locally the default applies.
const port = Number(process.env.WEB_PORT ?? 4173)

export default defineConfig({
  testDir: './e2e',
  // A failed test is reported, never re-run automatically (AC12), so evidence is kept for the single attempt.
  // TODO(rebase): uncertain merge — evidenceRetries (2) conflicts with main's retries: 0; please review
  retries: 0,
  reporter: evidenceReporters(),
  use: { baseURL: `http://localhost:${port}`, ...evidenceUse },
  webServer: {
    command: `pnpm build && pnpm preview --port ${port} --strictPort`,
    url: `http://localhost:${port}`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
})
