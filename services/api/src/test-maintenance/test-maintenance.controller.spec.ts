import { BadRequestException, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { identityFromHeaders } from '../capacity/identity';
import { FakeTestFixRepository } from './fake-test-fix.repository';
import { TestMaintenanceController } from './test-maintenance.controller';
import { TestMaintenanceService } from './test-maintenance.service';
import type { TestFileAccess } from './test-file.access';

const admin = { userId: 'a1', role: 'admin' } as const;
const customer = { userId: 'c1', role: 'customer' } as const;
const change = { ref: 'r1', productChanged: true, changedFiles: [] };
const report = {
  suites: [
    {
      file: 'health.spec.ts',
      specs: [
        {
          title: 'health',
          file: 'health.spec.ts',
          tests: [
            {
              projectName: 'api',
              status: 'unexpected',
              results: [{ status: 'failed', error: { message: 'Timeout 5000ms exceeded.' }, steps: [] }],
            },
          ],
        },
      ],
    },
  ],
};

function setup() {
  const files: TestFileAccess = { readLine: async () => undefined, replaceLine: async () => undefined };
  const repo = new FakeTestFixRepository();
  return { repo, controller: new TestMaintenanceController(new TestMaintenanceService(repo, files, '')) };
}

describe('TestMaintenanceController', () => {
  it('returns the maintenance report for a run (AC1)', async () => {
    const { controller } = setup();
    const result = await controller.run(admin, { report, change });
    expect(result.summary).toEqual({ failing: 1, unstable: 0, pendingFixes: 0 });
    expect(result.failures[0].label).toBe('possible product bug');
  });

  it('rejects a body without a report or change', async () => {
    const { controller } = setup();
    await expect(controller.run(admin, { report: undefined, change } as never)).rejects.toBeInstanceOf(BadRequestException);
    await expect(controller.run(admin, { report, change: undefined } as never)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('refuses a customer on every route (AC5, AC6)', async () => {
    const { controller } = setup();
    await expect(controller.run(customer, { report, change })).rejects.toBeInstanceOf(ForbiddenException);
    await expect(controller.list(customer)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(controller.approve(customer, 'x')).rejects.toBeInstanceOf(ForbiddenException);
    await expect(controller.reject(customer, 'x')).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('lists, and rejects a proposal as the reviewer (AC6)', async () => {
    const { controller, repo } = setup();
    const fix = await repo.propose({
      fingerprint: 'f',
      file: 'a.spec.ts',
      line: 1,
      before: 'a',
      after: 'b',
      evidence: { assertion: 'a', errorMessage: 'm', failingStep: 's' },
    });
    expect(await controller.list(admin, 'pending')).toHaveLength(1);
    await expect(controller.list(admin, 'bogus')).rejects.toBeInstanceOf(BadRequestException);
    expect((await controller.reject(admin, fix.id)).status).toBe('rejected');
  });
});

describe('identity on these routes', () => {
  beforeEach(() => vi.stubEnv('ALLOW_INSECURE_HEADER_IDENTITY', 'true'));
  afterEach(() => vi.unstubAllEnvs());

  it('answers 401 with no identity', () => {
    expect(() => identityFromHeaders(undefined, undefined)).toThrow(UnauthorizedException);
  });
});
