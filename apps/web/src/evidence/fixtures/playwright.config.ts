import { defineConfig } from '@playwright/test'
import { evidenceReporters, evidenceRetries, evidenceUse } from '../evidenceOptions'

const out = process.env.EVIDENCE_OUT!

export default defineConfig({
  testDir: '.',
  testMatch: '*.fixture.ts',
  outputDir: `${out}/test-results`,
  retries: evidenceRetries,
  use: { ...evidenceUse },
  reporter: evidenceReporters(out),
})
