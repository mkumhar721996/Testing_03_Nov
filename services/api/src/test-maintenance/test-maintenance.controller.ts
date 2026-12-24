import { BadRequestException, Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { CurrentIdentity, type Identity } from '../capacity/identity';
import type { ProductChange } from './failure.classifier';
import { assertReviewer } from './reviewer';
import type { FixStatus, StoredFix } from './test-fix.repository';
import { TestMaintenanceService, type MaintenanceReport } from './test-maintenance.service';

const STATUSES: FixStatus[] = ['pending', 'approved', 'rejected'];

@Controller('test-maintenance')
export class TestMaintenanceController {
  constructor(private readonly service: TestMaintenanceService) {}

  @Post('runs')
  async run(
    @CurrentIdentity() identity: Identity,
    @Body() body: { report: unknown; change: ProductChange },
  ): Promise<MaintenanceReport> {
    assertReviewer(identity);
    if (!body?.report || typeof body.report !== 'object') throw new BadRequestException('A Playwright JSON report is required.');
    const change = body.change;
    if (!change || typeof change.ref !== 'string' || typeof change.productChanged !== 'boolean') {
      throw new BadRequestException('A change with a ref and productChanged is required.');
    }
    return this.service.ingest(body.report, { ...change, changedFiles: change.changedFiles ?? [] });
  }

  @Get('fixes')
  async list(@CurrentIdentity() identity: Identity, @Query('status') status?: string): Promise<StoredFix[]> {
    if (status !== undefined && !STATUSES.includes(status as FixStatus)) {
      assertReviewer(identity);
      throw new BadRequestException('status must be pending, approved or rejected.');
    }
    return this.service.listFixes(identity, status as FixStatus | undefined);
  }

  @Post('fixes/:id/approve')
  approve(@CurrentIdentity() identity: Identity, @Param('id') id: string): Promise<StoredFix> {
    return this.service.approve(identity, id);
  }

  @Post('fixes/:id/reject')
  reject(@CurrentIdentity() identity: Identity, @Param('id') id: string): Promise<StoredFix> {
    return this.service.reject(identity, id);
  }
}
