import type { ReporterDescription } from '@playwright/test';

// Copy of apps/web/src/evidence/evidenceOptions.ts (the API has no shared package with the web app).
// API tests use the `request` fixture, so there is no page screenshot; the trace records requests.
export const evidenceUse = { screenshot: 'only-on-failure', trace: 'retain-on-failure' } as const;
export const evidenceRetries = 2;
export const evidenceReporters = (outDir = '.'): ReporterDescription[] => [
  ['list'],
  ['html', { open: 'never', outputFolder: `${outDir}/playwright-report` }],
  ['json', { outputFile: `${outDir}/test-results/results.json` }],
];
