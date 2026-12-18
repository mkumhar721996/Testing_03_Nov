import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { CurrentIdentity, type Identity } from '../capacity/identity';
import type { ActivityView, TripView } from './trip.model';
import { TripsService } from './trips.service';

@Controller('trips')
export class TripsController {
  constructor(private readonly trips: TripsService) {}

  @Get(':id')
  get(@CurrentIdentity() _identity: Identity, @Param('id') id: string): Promise<TripView> {
    return this.trips.get(id);
  }

  @Post(':id/activities')
  add(@CurrentIdentity() identity: Identity, @Param('id') id: string, @Body() body: unknown): Promise<ActivityView> {
    return this.trips.add(identity, id, body);
  }
}
