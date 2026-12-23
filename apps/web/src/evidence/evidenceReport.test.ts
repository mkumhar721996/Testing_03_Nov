// @vitest-environment node
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { evidenceRetries } from './evidenceOptions'

type Attachment = { name: string; contentType: string; path?: string }
type Attempt = { attachments: Attachment[] }
type Suite = { specs?: { title: string; tests: { results: Attempt[] }[] }[]; suites?: Suite[] }

const specsOf = (s: Suite): NonNullable<Suite['specs']> => [
  ...(s.specs ?? []),
  ...(s.suites ?? []).flatMap(specsOf),
]

let tmp: string
let failing: Attempt[]
let passing: Attempt[]

beforeAll(() => {
  tmp = mkdtempSync(join(tmpdir(), 'evidence-'))
  try {
    execFileSync(
      'pnpm',
      ['exec', 'playwright', 'test', '-c', 'src/evidence/fixtures/playwright.config.ts'],
      { env: { ...process.env, EVIDENCE_OUT: tmp }, stdio: 'pipe' },
    )
  } catch {
    // the failing fixture makes the run exit non-zero; that is expected
  }
  const report = JSON.parse(readFileSync(`${tmp}/test-results/results.json`, 'utf8')) as {
    suites: Suite[]
  }
  const specs = report.suites.flatMap(specsOf)
  const resultsOf = (title: string) => specs.find((s) => s.title === title)!.tests[0].results
  failing = resultsOf('fails on every attempt')
  passing = resultsOf('passes first time')
}, 120_000)

afterAll(() => rmSync(tmp, { recursive: true, force: true }))

describe('failing test', () => {
  it('keeps a screenshot on every failed attempt', () => {
    for (const a of failing) {
      expect(
        a.attachments.some(
          (x) => x.name === 'screenshot' && x.contentType === 'image/png' && existsSync(x.path!),
        ),
      ).toBe(true)
    }
  })

  it('keeps a trace on every failed attempt', () => {
    for (const a of failing) {
      expect(
        a.attachments.some(
          (x) => x.name === 'trace' && x.path!.endsWith('.zip') && existsSync(x.path!),
        ),
      ).toBe(true)
    }
  })
})

describe('results entry', () => {
  it('links the evidence', () => {
    expect(existsSync(`${tmp}/playwright-report/index.html`)).toBe(true)
    const data = readdirSync(`${tmp}/playwright-report/data`)
    expect(data.some((f) => f.endsWith('.png'))).toBe(true)
    expect(data.some((f) => f.endsWith('.zip'))).toBe(true)
  })
})

describe('rerun attempts', () => {
  it('each failed attempt has its own evidence', () => {
    expect(failing).toHaveLength(1 + evidenceRetries)
    const traces = failing.flatMap((a) =>
      a.attachments.filter((x) => x.name === 'trace').map((x) => x.path),
    )
    expect(new Set(traces).size).toBe(1 + evidenceRetries)
  })
})

describe('passing test', () => {
  it('has no screenshot or trace', () => {
    expect(
      passing.flatMap((a) => a.attachments.filter((x) => ['screenshot', 'trace'].includes(x.name))),
    ).toEqual([])
  })
})
