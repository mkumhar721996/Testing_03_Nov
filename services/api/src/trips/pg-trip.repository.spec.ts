import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PgTripRepository } from './pg-trip.repository';

const url = process.env.TEST_DATABASE_URL;

const migration = readFileSync(join(__dirname, '../../migrations/006_trips.sql'), 'utf8');

describe.skipIf(!url)('PgTripRepository (set TEST_DATABASE_URL to run)', () => {
  let pool: Pool;
  let repo: PgTripRepository;
  let tripId: string;

  beforeAll(async () => {
    pool = new Pool({ connectionString: url });
    await pool.query(migration);
    await pool.query(migration);
    repo = new PgTripRepository(pool);
    tripId = randomUUID();
    await pool.query(`INSERT INTO trips (id, name, start_date, end_date) VALUES ($1, 'Lisbon', '2026-05-12', '2026-05-15')`, [
      tripId,
    ]);
  });

  afterAll(async () => {
    await pool.end();
  });

  it('reads the trip with plain ISO dates', async () => {
    expect(await repo.getTrip(tripId)).toEqual({ id: tripId, name: 'Lisbon', startDate: '2026-05-12', endDate: '2026-05-15' });
    expect(await repo.getTrip('not-a-trip')).toBeNull();
  });

  it('stores the activity and one audit row with actor and after-values', async () => {
    const a = await repo.addActivity(tripId, { name: 'Fado', day: '2026-05-13', time: '20:30', kind: 'Food' }, 'u1');
    expect(a).toMatchObject({ name: 'Fado', time: '20:30', kind: 'Food' });
    const { rows } = await pool.query(`SELECT actor, after FROM trip_audit_log WHERE activity_id = $1`, [a.id]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ actor: 'u1', after: { name: 'Fado', day: '2026-05-13' } });
  });

  it('lists activities ordered by day then time', async () => {
    await repo.addActivity(tripId, { name: 'Late', day: '2026-05-14', time: '21:00', kind: 'Food' }, 'u1');
    await repo.addActivity(tripId, { name: 'Early', day: '2026-05-14', time: '08:00', kind: 'Sight' }, 'u1');
    const names = (await repo.listActivities(tripId)).filter((a) => a.day === '2026-05-14').map((a) => a.name);
    expect(names).toEqual(['Early', 'Late']);
  });
});
