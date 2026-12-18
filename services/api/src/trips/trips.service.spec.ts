import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { FakeTripRepository } from './fake-trip.repository';
import { datesBetween } from './trip.validation';
import { TripsService } from './trips.service';

const identity = { userId: 'u1', role: 'customer' } as const;

describe('TripsService', () => {
  it('lists dates as plain ISO days across a month end', () => {
    expect(datesBetween('2026-05-30', '2026-06-02')).toEqual(['2026-05-30', '2026-05-31', '2026-06-01', '2026-06-02']);
  });

  it('accepts the first and last day of the range, refuses an impossible date', async () => {
    const repo = new FakeTripRepository();
    repo.seed({ id: 't1', name: 'T', startDate: '2026-05-12', endDate: '2026-05-13' });
    const service = new TripsService(repo);
    for (const day of ['2026-05-12', '2026-05-13']) {
      await service.add(identity, 't1', { name: 'A', day, time: '09:00', kind: 'Sight' });
    }
    await expect(
      service.add(identity, 't1', { name: 'A', day: '2026-02-30', time: '09:00', kind: 'Sight' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(repo.audit).toHaveLength(2);
  });
});
