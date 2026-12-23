import { defineConfig } from '@playwright/test';
import { evidenceReporters, evidenceUse } from './test/evidence-options';

// A test run gives each suite its own port; locally the default applies.
const port = Number(process.env.API_PORT ?? 3100);

export default defineConfig({
  testDir: './test/e2e',
  // A failed test is reported, never re-run automatically (AC12), so evidence is kept for the single attempt.
  // TODO(rebase): uncertain merge — evidenceRetries (2) conflicts with main's retries: 0; please review
  retries: 0,
  reporter: evidenceReporters(),
  use: { baseURL: `http://localhost:${port}`, ...evidenceUse },
  webServer: {
    command: 'pnpm build && pnpm start',
    url: `http://localhost:${port}/health`,
    env: { PORT: String(port), DATABASE_URL: process.env.DATABASE_URL ?? '' },
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
