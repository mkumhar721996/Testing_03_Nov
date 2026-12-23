import type { ReporterDescription } from '@playwright/test'

// What a Playwright run keeps as evidence: a screenshot and a trace for every
// failed attempt (reruns included), nothing for passing tests.
export const evidenceUse = { screenshot: 'only-on-failure', trace: 'retain-on-failure' } as const
export const evidenceRetries = 2
export const evidenceReporters = (outDir = '.'): ReporterDescription[] => [
  ['list'],
  ['html', { open: 'never', outputFolder: `${outDir}/playwright-report` }],
  ['json', { outputFile: `${outDir}/test-results/results.json` }],
]
