import { defineConfig } from '@playwright/test';
import { evidenceReporters, evidenceRetries, evidenceUse } from './test/evidence-options';

const port = 3100;

export default defineConfig({
  testDir: './test/e2e',
  retries: evidenceRetries,
  reporter: evidenceReporters(),
  use: { baseURL: `http://localhost:${port}`, ...evidenceUse },
  webServer: {
    command: 'pnpm build && pnpm start',
    url: `http://localhost:${port}/health`,
    env: { PORT: String(port) },
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
