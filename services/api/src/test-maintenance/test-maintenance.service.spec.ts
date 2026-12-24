import { ConflictException, ForbiddenException } from '@nestjs/common';
import { beforeEach, describe, expect, it } from 'vitest';
import { FakeTestFixRepository } from './fake-test-fix.repository';
import type { ProductChange } from './failure.classifier';
import { TestMaintenanceService } from './test-maintenance.service';
import { FixConflictError, type TestFileAccess } from './test-file.access';

const admin = { userId: 'a1', role: 'admin' } as const;
const customer = { userId: 'c1', role: 'customer' } as const;
const FILE = 'services/api/test/e2e/health.spec.ts';
const ORIGINAL = "  expect(body).toBe('ok');";
const BASE = 'https://artifacts.example';
const changed: ProductChange = { ref: 'r1', productChanged: true, changedFiles: ['services/api/src/health/health.controller.ts'] };
const unchanged: ProductChange = { ref: 'r2', productChanged: false, changedFiles: [] };

class FakeFiles implements TestFileAccess {
  readonly writes: string[] = [];
  private readonly lines = new Map<string, string[]>();
  constructor(file: string, content: string[]) {
    this.lines.set(file, content);
  }
  line(file: string, n: number): string | undefined {
    return this.lines.get(file)?.[n - 1];
  }
  async readLine(file: string, n: number) {
    return this.line(file, n);
  }
  async replaceLine(file: string, n: number, before: string, after: string) {
    if (this.line(file, n) !== before) throw new FixConflictError('changed');
    this.lines.get(file)![n - 1] = after;
    this.writes.push(`${file}:${n}`);
  }
}

function test(opts: { project: string; title: string; status: string; message: string; line?: number; results?: number }) {
  const failed = {
    status: 'failed',
    error: { message: opts.message, location: { file: '/r/x.spec.ts', line: opts.line ?? 6, column: 3 } },
    steps: [{ title: 'GET /health', error: { message: opts.message } }],
    attachments: [
      { name: 'trace', path: 'health/trace.zip' },
      { name: 'screenshot', path: 'health/test-failed-1.png' },
    ],
  };
  return {
    suites: [
      {
        file: 'health.spec.ts',
        specs: [
          {
            title: opts.title,
            file: 'health.spec.ts',
            tests: [
              {
                projectName: opts.project,
                status: opts.status,
                results: opts.status === 'flaky' ? [failed, { status: 'passed' }] : [failed],
              },
            ],
          },
        ],
      },
    ],
  };
}

const mismatchMsg = 'expect(received).toBe(expected) // Object.is equality\n\nExpected: "ok"\nReceived: "healthy"';
const mismatchReport = () => test({ project: 'api', title: 'health', status: 'unexpected', message: mismatchMsg });
const timeoutReport = () =>
  test({ project: 'api', title: 'health', status: 'unexpected', message: 'Timeout 5000ms exceeded.' });
const flakyReport = () => test({ project: 'api', title: 'health', status: 'flaky', message: 'Timeout 5000ms exceeded.' });

describe('TestMaintenanceService', () => {
  let repo: FakeTestFixRepository;
  let files: FakeFiles;
  let service: TestMaintenanceService;

  beforeEach(() => {
    repo = new FakeTestFixRepository();
    files = new FakeFiles(FILE, ['', '', '', '', '', ORIGINAL, '']);
    service = new TestMaintenanceService(repo, files, BASE);
  });

  it('reports a broken web test and a broken api test as failing (AC1)', async () => {
    const web = test({ project: 'web', title: 'home', status: 'unexpected', message: 'Timeout 1ms exceeded.' });
    const api = mismatchReport();
    const report = await service.ingest({ suites: [...web.suites, ...api.suites] }, changed);
    expect(report.failures.map((f) => f.project)).toEqual(['web', 'api']);
    expect(report.failures.every((f) => f.status === 'failing' || f.status === 'unstable')).toBe(true);
    expect(report.summary.failing).toBe(2);
    expect(report.changeRef).toBe('r1');
  });

  it('gives each failing test exactly one label (AC2)', async () => {
    const a = await service.ingest(mismatchReport(), changed);
    const b = await service.ingest(timeoutReport(), changed);
    expect(['test needs updating', 'possible product bug']).toContain(a.failures[0].label);
    expect(['test needs updating', 'possible product bug']).toContain(b.failures[0].label);
  });

  it('proposes a fix for a failure labelled test needs updating (AC3)', async () => {
    const report = await service.ingest(mismatchReport(), changed);
    const f = report.failures[0];
    expect(f.label).toBe('test needs updating');
    expect(f.fix).toMatchObject({
      status: 'pending',
      file: FILE,
      line: 6,
      before: ORIGINAL,
      after: "  expect(body).toBe('healthy');",
    });
  });

  it('proposes no fix for a possible product bug (AC4)', async () => {
    const report = await service.ingest(timeoutReport(), changed);
    const f = report.failures[0];
    expect(f.label).toBe('possible product bug');
    expect(f.fix).toBeUndefined();
    expect(await repo.list()).toHaveLength(0);
  });

  it('approving a pending fix changes the test line (AC5)', async () => {
    const fixId = (await service.ingest(mismatchReport(), changed)).failures[0].fix!.id;
    await service.approve(admin, fixId);
    expect(files.line(FILE, 6)).toBe("  expect(body).toBe('healthy');");
    expect(files.writes).toEqual([`${FILE}:6`]);
    const stored = await repo.get(fixId);
    expect(stored).toMatchObject({ status: 'approved', decidedBy: 'a1' });
  });

  it('refuses approval by a non-reviewer and leaves the line unchanged (AC5)', async () => {
    const fixId = (await service.ingest(mismatchReport(), changed)).failures[0].fix!.id;
    await expect(service.approve(customer, fixId)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.reject(customer, fixId)).rejects.toBeInstanceOf(ForbiddenException);
    expect(files.line(FILE, 6)).toBe(ORIGINAL);
    expect((await repo.get(fixId))?.status).toBe('pending');
  });

  it('answers 409 and keeps the proposal pending when the line was edited since (AC5)', async () => {
    const fixId = (await service.ingest(mismatchReport(), changed)).failures[0].fix!.id;
    await files.replaceLine(FILE, 6, ORIGINAL, "  expect(body).toBe('edited');");
    await expect(service.approve(admin, fixId)).rejects.toBeInstanceOf(ConflictException);
    expect(files.line(FILE, 6)).toBe("  expect(body).toBe('edited');");
    expect((await repo.get(fixId))?.status).toBe('pending');
  });

  it('rejecting a fix leaves the test unchanged (AC6)', async () => {
    const fixId = (await service.ingest(mismatchReport(), changed)).failures[0].fix!.id;
    await service.reject(admin, fixId);
    expect(files.line(FILE, 6)).toBe(ORIGINAL);
    expect((await repo.get(fixId))?.status).toBe('rejected');
    await expect(service.approve(admin, fixId)).rejects.toBeInstanceOf(ConflictException);
    expect(files.line(FILE, 6)).toBe(ORIGINAL);
    expect(files.writes).toEqual([]);
  });

  it('running the suite again does not change an unapproved test (AC7)', async () => {
    await service.ingest(mismatchReport(), changed);
    await service.ingest(mismatchReport(), changed);
    expect(files.writes).toEqual([]);
    expect(files.line(FILE, 6)).toBe(ORIGINAL);
  });

  it('reports an intermittent failure with no product change as unstable (AC8)', async () => {
    const report = await service.ingest(flakyReport(), unchanged);
    expect(report.failures[0]).toMatchObject({ status: 'unstable' });
    expect(report.failures[0].label).toBeUndefined();
    expect(report.summary).toMatchObject({ failing: 0, unstable: 1 });
  });

  it('gives an unstable test no fix (AC9)', async () => {
    const report = await service.ingest(
      test({ project: 'api', title: 'health', status: 'flaky', message: mismatchMsg }),
      unchanged,
    );
    expect(report.failures[0].status).toBe('unstable');
    expect(report.failures[0].fix).toBeUndefined();
    expect(await repo.list()).toHaveLength(0);
  });

  it('every label carries its evidence (AC10)', async () => {
    const evidence = {
      assertion: expect.any(String),
      errorMessage: expect.any(String),
      failingStep: 'GET /health',
      traceLink: 'https://artifacts.example/health/trace.zip',
      screenshotLink: 'https://artifacts.example/health/test-failed-1.png',
    };
    const fixable = (await service.ingest(mismatchReport(), changed)).failures[0];
    expect(fixable.evidence).toEqual({
      ...evidence,
      assertion: 'expect(received).toBe(expected)',
      errorMessage: expect.stringContaining('Received: "healthy"'),
    });
    const bug = (await service.ingest(timeoutReport(), changed)).failures[0];
    expect(bug.evidence).toEqual({ ...evidence, assertion: 'Timeout 5000ms exceeded.' });
  });

  it('an undecided fix is still pending after another run (AC11)', async () => {
    const first = await service.ingest(mismatchReport(), changed);
    const second = await service.ingest(mismatchReport(), changed);
    expect(second.failures[0].fix?.status).toBe('pending');
    expect(second.failures[0].fix?.id).toBe(first.failures[0].fix?.id);
    expect(await repo.list('pending')).toHaveLength(1);
    expect(second.summary.pendingFixes).toBe(1);
  });

  it('lists proposals for a reviewer only', async () => {
    await service.ingest(mismatchReport(), changed);
    expect(await service.listFixes(admin, 'pending')).toHaveLength(1);
    await expect(service.listFixes(customer)).rejects.toBeInstanceOf(ForbiddenException);
  });
});
