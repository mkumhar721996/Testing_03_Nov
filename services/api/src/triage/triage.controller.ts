import { Controller, Get, Inject, Param } from '@nestjs/common';
import type { TriagedFailure } from './triage.model';
import { TRIAGE_REPOSITORY, type TriageRepository } from './triage.repository';

export type FailureView = TriagedFailure & { reportedAsRealDefect: boolean };

@Controller()
export class TriageController {
  constructor(@Inject(TRIAGE_REPOSITORY) private readonly repo: TriageRepository) {}

  @Get('runs/:runId/failures')
  async list(@Param('runId') runId: string): Promise<FailureView[]> {
    const failures = await this.repo.listFailures(runId);
    return failures.map((f) => ({ ...f, reportedAsRealDefect: f.label === 'real_defect' }));
  }
}
