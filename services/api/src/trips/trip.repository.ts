import type { ActivityView, DatedActivity, NewActivity, TripRow } from './trip.model';

export const TRIP_REPOSITORY = Symbol('TRIP_REPOSITORY');

export interface TripRepository {
  getTrip(id: string): Promise<TripRow | null>;
  /** Every activity of the trip, ordered by day then time. */
  listActivities(tripId: string): Promise<DatedActivity[]>;
  /** Inserts the activity and its audit entry in one transaction. */
  addActivity(tripId: string, a: NewActivity, actor: string): Promise<ActivityView>;
}
