import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import type { ActivityView, DatedActivity, NewActivity, TripRow } from './trip.model';
import type { TripRepository } from './trip.repository';

const ACTIVITY_COLUMNS = `id, name, to_char(start_time, 'HH24:MI') AS time, kind`;

export class PgTripRepository implements TripRepository {
  constructor(private readonly pool: Pool) {}

  async getTrip(id: string): Promise<TripRow | null> {
    const { rows } = await this.pool.query<TripRow>(
      `SELECT id, name, to_char(start_date, 'YYYY-MM-DD') AS "startDate", to_char(end_date, 'YYYY-MM-DD') AS "endDate"
       FROM trips WHERE id::text = $1`,
      [id],
    );
    return rows[0] ?? null;
  }

  async listActivities(tripId: string): Promise<DatedActivity[]> {
    const { rows } = await this.pool.query<DatedActivity>(
      `SELECT ${ACTIVITY_COLUMNS}, to_char(day, 'YYYY-MM-DD') AS day
       FROM trip_activities WHERE trip_id = $1 ORDER BY day, start_time, created_at`,
      [tripId],
    );
    return rows;
  }

  async addActivity(tripId: string, a: NewActivity, actor: string): Promise<ActivityView> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const { rows } = await client.query<ActivityView>(
        `INSERT INTO trip_activities (id, trip_id, day, start_time, kind, name)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING ${ACTIVITY_COLUMNS}`,
        [randomUUID(), tripId, a.day, a.time, a.kind, a.name],
      );
      const activity = rows[0];
      await client.query(
        `INSERT INTO trip_audit_log (id, trip_id, activity_id, actor, action, before, after)
         VALUES ($1, $2, $3, $4, 'activity.added', NULL, $5)`,
        [randomUUID(), tripId, activity.id, actor, JSON.stringify({ ...activity, day: a.day })],
      );
      await client.query('COMMIT');
      return activity;
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  }
}
