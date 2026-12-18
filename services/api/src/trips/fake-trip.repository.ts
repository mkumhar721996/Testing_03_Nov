import { randomUUID } from 'node:crypto';
import type { ActivityView, DatedActivity, NewActivity, TripRow } from './trip.model';
import type { TripRepository } from './trip.repository';

export interface FakeAuditEntry {
  tripId: string;
  activityId: string;
  actor: string;
  action: string;
  after: ActivityView & { day: string };
}

/** In-memory TripRepository for unit tests. */
export class FakeTripRepository implements TripRepository {
  private readonly trips = new Map<string, TripRow>();
  private readonly activities: (DatedActivity & { tripId: string })[] = [];
  readonly audit: FakeAuditEntry[] = [];

  seed(trip: TripRow): void {
    this.trips.set(trip.id, trip);
  }

  async getTrip(id: string): Promise<TripRow | null> {
    return this.trips.get(id) ?? null;
  }

  async listActivities(tripId: string): Promise<DatedActivity[]> {
    return this.activities
      .filter((a) => a.tripId === tripId)
      .map(({ tripId: _t, ...a }) => a)
      .sort((a, b) => a.day.localeCompare(b.day) || a.time.localeCompare(b.time));
  }

  async addActivity(tripId: string, a: NewActivity, actor: string): Promise<ActivityView> {
    const view: ActivityView = { id: randomUUID(), name: a.name, time: a.time, kind: a.kind };
    this.activities.push({ ...view, day: a.day, tripId });
    this.audit.push({
      tripId,
      activityId: view.id,
      actor,
      action: 'activity.added',
      after: { ...view, day: a.day },
    });
    return view;
  }
}
