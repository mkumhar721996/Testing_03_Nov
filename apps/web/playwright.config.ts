import { defineConfig } from '@playwright/test'
import { evidenceReporters, evidenceRetries, evidenceUse } from './src/evidence/evidenceOptions'

export default defineConfig({
  testDir: './e2e',
  retries: evidenceRetries,
  reporter: evidenceReporters(),
  use: { baseURL: 'http://localhost:4173', ...evidenceUse },
  webServer: {
    command: 'pnpm build && pnpm preview --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
})
