import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Identity } from '../capacity/identity';
import { ActivityReportService } from './activity-report.service';
import { FakeActivityReportRepository } from './fake-activity-report.repository';

const opAdmin: Identity = { userId: 'a1', role: 'admin', operatorId: 'op-a' };

describe('ActivityReportService', () => {
  let repo: FakeActivityReportRepository;
  let service: ActivityReportService;

  beforeEach(() => {
    repo = new FakeActivityReportRepository();
    service = new ActivityReportService(repo);
  });

  it('asks the repository for the identity operator only (AC1)', async () => {
    await service.report(opAdmin, '2026-12-01', '2026-12-07');
    expect(repo.calls).toEqual([{ operatorId: 'op-a', fromDay: '2026-12-01', toDay: '2026-12-07' }]);
  });

  it('refuses an admin without an operator and a customer (AC1)', async () => {
    await expect(service.report({ userId: 'u', role: 'admin' }, '2026-12-01', '2026-12-07')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    await expect(
      service.report({ userId: 'u', role: 'customer', operatorId: 'op-a' }, '2026-12-01', '2026-12-07'),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(repo.calls).toHaveLength(0);
  });

  it('refuses an end date before the start date (AC8)', async () => {
    await expect(service.report(opAdmin, '2026-12-08', '2026-12-01')).rejects.toBeInstanceOf(BadRequestException);
    expect(repo.calls).toHaveLength(0);
  });

  it('refuses days that are not real dates', async () => {
    await expect(service.report(opAdmin, '2026-02-30', '2026-12-01')).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.report(opAdmin, undefined as unknown as string, '2026-12-01')).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('accepts a single-day range and returns the figures (AC7, AC10)', async () => {
    const figures = await service.report(opAdmin, '2026-12-01', '2026-12-01');
    expect(figures).toEqual({ spins: 0, winsAmount: 0, winningSpins: 0, activePlayers: 0, jackpotHits: 0 });
  });
});
