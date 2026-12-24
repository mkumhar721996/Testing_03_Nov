import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { requestGeneration } from './generate';
import * as generateModule from './generate';
import type {
  Authored,
  CheckResult,
  GenerationDeps,
  Proposal,
  TestAuthor,
  TrackerCriterion,
} from './types';

const approved = (storyId: string, number: number, approvedFlag = true): TrackerCriterion => ({
  storyId,
  storyTitle: 'T',
  number,
  text: `criterion ${storyId}#${number}`,
  approved: approvedFlag,
});

const apiCode = `import { test, expect } from '@playwright/test';
test('a', async ({ request }) => { expect((await request.get('/health')).ok()).toBeTruthy(); });`;
const webCode = `import { test, expect } from '@playwright/test';
test('a', async ({ page }) => { await page.goto('/'); await expect(page).toHaveURL(/\\//); });`;

const testVerdict = (kind: 'web' | 'api'): Authored => ({
  verdict: 'test',
  kind,
  fileName: 'x',
  code: kind === 'api' ? apiCode : webCode,
});

function makeDeps(opts: {
  criteria: TrackerCriterion[];
  verdicts?: Record<string, Authored>;
  checks?: CheckResult;
}) {
  const authorCalls: TrackerCriterion[] = [];
  const published: Proposal[] = [];
  const author: TestAuthor = {
    async author(c) {
      authorCalls.push(c);
      return opts.verdicts?.[`${c.storyId}#${c.number}`] ?? testVerdict('api');
    },
  };
  const deps: GenerationDeps = {
    readTracker: async () => opts.criteria,
    author,
    checks: async () => opts.checks ?? { ok: true, output: '' },
    publisher: {
      async publish(p) {
        published.push(p);
        return { url: 'https://example.test/pr/1' };
      },
    },
    baseBranch: 'main',
    newRunId: () => 'run1',
  };
  return { deps, authorCalls, published };
}

const req = { release: 'r1', requestedBy: 'sam', trackerPath: 'tracker.xlsx' };

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('requestGeneration', () => {
  it('turns an approved, testable API criterion into a Playwright test (AC1, AC3)', async () => {
    const { deps, published } = makeDeps({ criteria: [approved('S-1', 1)], verdicts: { 'S-1#1': testVerdict('api') } });
    const res = await requestGeneration(req, deps);
    const f = res.files.find((x) => x.path.endsWith('S-1-ac1.spec.ts'));
    expect(f?.path).toBe('services/api/test/e2e/generated/S-1-ac1.spec.ts');
    expect(f?.content).toContain("from '@playwright/test'");
    expect(f?.content).toMatch(/\btest\(/);
    expect(published[0].files).toEqual(res.files);
  });

  it('places a web journey under the web app (AC2)', async () => {
    const { deps } = makeDeps({ criteria: [approved('S-2', 1)], verdicts: { 'S-2#1': testVerdict('web') } });
    const res = await requestGeneration(req, deps);
    expect(res.files[0].path).toBe('apps/web/e2e/generated/S-2-ac1.spec.ts');
  });

  it('delivers a proposed change on a testgen/ branch, never the base branch (AC4)', async () => {
    const { deps, published } = makeDeps({ criteria: [approved('S-1', 1)] });
    const res = await requestGeneration(req, deps);
    expect(published).toHaveLength(1);
    expect(published[0].branch).toBe('testgen/r1-run1');
    expect(published[0].baseBranch).toBe('main');
    expect(published[0].body).toContain('sam');
    expect(res.url).toBe('https://example.test/pr/1');
    expect(res.runId).toBe('run1');
  });

  it('starts a run when a person submits a request and rejects an empty requester (AC7)', async () => {
    const { deps, authorCalls } = makeDeps({ criteria: [approved('S-1', 1)] });
    const res = await requestGeneration(req, deps);
    expect(res.runId).toMatch(/^run/);
    expect(authorCalls.length).toBeGreaterThan(0);
    await expect(requestGeneration({ ...req, requestedBy: ' ' }, deps)).rejects.toThrow(/requestedBy/);
  });

  it('never calls the author for an unapproved story (AC9)', async () => {
    const { deps, authorCalls, published } = makeDeps({ criteria: [approved('S-9', 1, false)] });
    const res = await requestGeneration(req, deps);
    expect(authorCalls).toHaveLength(0);
    expect(res.files).toEqual([]);
    expect(res.flagged).toEqual([]);
    expect(published[0].files).toEqual([]);
  });

  it('flags an ambiguous criterion and writes no test for it (AC10)', async () => {
    const { deps, published } = makeDeps({
      criteria: [approved('S-4', 1)],
      verdicts: { 'S-4#1': { verdict: 'flag', reason: 'no measurable outcome' } },
    });
    const res = await requestGeneration(req, deps);
    expect(res.files.some((f) => f.path.includes('S-4-ac1'))).toBe(false);
    expect(res.flagged).toEqual([
      { storyId: 'S-4', number: 1, text: expect.any(String), reason: 'no measurable outcome' },
    ]);
    expect(published[0].body).toContain('Needs a person');
    expect(published[0].body).toContain('S-4');
  });

  it('flags a criterion whose generated code is not a valid Playwright test (AC10)', async () => {
    const { deps } = makeDeps({
      criteria: [approved('S-5', 1)],
      verdicts: { 'S-5#1': { verdict: 'test', kind: 'web', fileName: 'x', code: 'nonsense' } },
    });
    const res = await requestGeneration(req, deps);
    expect(res.files).toEqual([]);
    expect(res.flagged[0]).toMatchObject({ storyId: 'S-5', number: 1 });
  });

  it('does not publish when the static checks fail (AC11)', async () => {
    const { deps, published } = makeDeps({
      criteria: [approved('S-1', 1)],
      checks: { ok: false, output: 'tsc exploded' },
    });
    await expect(requestGeneration(req, deps)).rejects.toThrow(/checks failed/);
    expect(published).toHaveLength(0);
  });
});

describe('no automatic start (AC6)', () => {
  it('importing the CLI and letting time pass starts no run', async () => {
    vi.useFakeTimers();
    const spy = vi.spyOn(generateModule, 'requestGeneration');
    await import('./cli');
    await vi.advanceTimersByTimeAsync(7 * 24 * 3600 * 1000);
    expect(spy).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('the module has no scheduler and the running API does not import it', () => {
    const dir = __dirname;
    const sources = readdirSync(dir).filter((f) => f.endsWith('.ts') && !f.endsWith('.spec.ts'));
    for (const f of sources) {
      expect(readFileSync(join(dir, f), 'utf8'), f).not.toMatch(/setInterval|setTimeout|cron|schedule/i);
    }
    expect(readFileSync(join(dir, '..', 'app.module.ts'), 'utf8')).not.toMatch(/testgen/);
  });
});
