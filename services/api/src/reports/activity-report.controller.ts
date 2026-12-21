import { Controller, Get, Query } from '@nestjs/common';
import { CurrentIdentity, type Identity } from '../capacity/identity';
import type { ActivityFigures } from './activity-report.repository';
import { ActivityReportService } from './activity-report.service';

@Controller()
export class ActivityReportController {
  constructor(private readonly reports: ActivityReportService) {}

  @Get('reports/activity')
  activity(
    @CurrentIdentity() identity: Identity,
    @Query('from') from: string,
    @Query('to') to: string,
  ): Promise<ActivityFigures> {
    return this.reports.report(identity, from, to);
  }
}
