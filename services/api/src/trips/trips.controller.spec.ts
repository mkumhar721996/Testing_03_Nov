import { BadRequestException, NotFoundException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { FakeTripRepository } from './fake-trip.repository';
import { TripsController } from './trips.controller';
import { TripsService } from './trips.service';

const id = { userId: 'u1', role: 'customer' } as const;
const body = { name: 'Fado dinner', day: '2026-05-13', time: '20:30', kind: 'Food' };

function setup() {
  const repo = new FakeTripRepository();
  repo.seed({ id: 't1', name: 'Lisbon and Porto', startDate: '2026-05-12', endDate: '2026-05-15' });
  return { repo, controller: new TripsController(new TripsService(repo)) };
}

describe('TripsController', () => {
  it('derives one Day N column per date in the range, empty days included (AC1, AC3)', async () => {
    const { controller, repo } = setup();
    await repo.addActivity('t1', { name: 'Walk', day: '2026-05-12', time: '16:00', kind: 'Sight' }, 'u1');
    const trip = await controller.get(id, 't1');
    expect(trip.days.map((d) => [d.label, d.date])).toEqual([
      ['Day 1', '2026-05-12'],
      ['Day 2', '2026-05-13'],
      ['Day 3', '2026-05-14'],
      ['Day 4', '2026-05-15'],
    ]);
    expect(trip.days[0].activities).toHaveLength(1);
    expect(trip.days[3].activities).toEqual([]);
  });

  it('sorts a day by time', async () => {
    const { controller } = setup();
    await controller.add(id, 't1', { ...body, time: '20:30' });
    await controller.add(id, 't1', { ...body, name: 'Lunch', time: '12:00' });
    const day = (await controller.get(id, 't1')).days[1];
    expect(day.activities.map((a) => a.time)).toEqual(['12:00', '20:30']);
  });

  it('returns the new activity and records one audit entry (AC6)', async () => {
    const { controller, repo } = setup();
    const res = await controller.add(id, 't1', body);
    expect(res).toMatchObject({ name: 'Fado dinner', time: '20:30', kind: 'Food' });
    expect(repo.audit).toHaveLength(1);
    expect(repo.audit[0]).toMatchObject({ actor: 'u1', action: 'activity.added' });
  });

  it('rejects an empty name with the AC message (AC5, AC6)', async () => {
    const { controller } = setup();
    const err = await controller.add(id, 't1', { ...body, name: '  ' }).catch((e) => e);
    expect(err).toBeInstanceOf(BadRequestException);
    expect(err.message).toBe('Enter a name for this activity.');
  });

  it('rejects a day outside the trip, a bad time and a bad kind', async () => {
    const { controller, repo } = setup();
    for (const bad of [{ day: '2026-05-16' }, { day: '2026-05-11' }, { day: 'x' }, { time: '25:00' }, { kind: 'Spa' }]) {
      await expect(controller.add(id, 't1', { ...body, ...bad })).rejects.toBeInstanceOf(BadRequestException);
    }
    expect(repo.audit).toHaveLength(0);
  });

  it('answers 404 for an unknown trip', async () => {
    const { controller } = setup();
    await expect(controller.get(id, 'nope')).rejects.toBeInstanceOf(NotFoundException);
    await expect(controller.add(id, 'nope', body)).rejects.toBeInstanceOf(NotFoundException);
  });
});
