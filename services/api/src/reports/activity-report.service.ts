import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { assertDay } from '../capacity/capacity.service';
import { assertOperatorAdmin, type Identity } from '../capacity/identity';
import {
  ACTIVITY_REPORT_REPOSITORY,
  type ActivityFigures,
  type ActivityReportRepository,
} from './activity-report.repository';

@Injectable()
export class ActivityReportService {
  constructor(@Inject(ACTIVITY_REPORT_REPOSITORY) private readonly repo: ActivityReportRepository) {}

  /** The operator comes from the identity only, never from the request (ADR-0019). */
  async report(identity: Identity, from: string, to: string): Promise<ActivityFigures> {
    const operatorId = assertOperatorAdmin(identity);
    const fromDay = assertDay(from);
    const toDay = assertDay(to);
    if (toDay < fromDay) {
      throw new BadRequestException('The end date must be on or after the start date.');
    }
    return this.repo.activity(operatorId, fromDay, toDay);
  }
}
