import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { Identity } from '../capacity/identity';
import type { ActivityView, TripRow, TripView } from './trip.model';
import { TRIP_REPOSITORY, type TripRepository } from './trip.repository';
import { datesBetween, parseNewActivity } from './trip.validation';

@Injectable()
export class TripsService {
  constructor(@Inject(TRIP_REPOSITORY) private readonly repo: TripRepository) {}

  private async trip(id: string): Promise<TripRow> {
    const trip = await this.repo.getTrip(id);
    if (!trip) throw new NotFoundException('Trip not found.');
    return trip;
  }

  async get(id: string): Promise<TripView> {
    const trip = await this.trip(id);
    const activities = await this.repo.listActivities(id);
    return {
      ...trip,
      days: datesBetween(trip.startDate, trip.endDate).map((date, i) => ({
        label: `Day ${i + 1}`,
        date,
        activities: activities
          .filter((a) => a.day === date)
          .sort((a, b) => a.time.localeCompare(b.time))
          .map(({ day: _day, ...a }) => a),
      })),
    };
  }

  async add(identity: Identity, tripId: string, body: unknown): Promise<ActivityView> {
    const trip = await this.trip(tripId);
    return this.repo.addActivity(tripId, parseNewActivity(body, trip), identity.userId);
  }
}
