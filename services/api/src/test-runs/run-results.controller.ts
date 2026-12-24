import { BadRequestException, Body, Controller, Get, HttpCode, Inject, NotFoundException, Param, Post, UseGuards } from '@nestjs/common';
import { IngestGuard } from './ingest.guard';
import type { RunResult } from './run-result.model';
import { RUN_RESULT_REPOSITORY, type RunResultRepository } from './run-result.repository';
import { summariseRun } from './run-result.summary';
import { validateNewRun } from './run-result.validation';

/** Reads are open until the auth story lands; ingest is for the test agent only. */
@Controller()
export class RunResultsController {
  constructor(@Inject(RUN_RESULT_REPOSITORY) private readonly repo: RunResultRepository) {}

  @Get('proposed-changes/:changeId/runs/latest')
  async latest(@Param('changeId') changeId: string): Promise<RunResult> {
    const run = await this.repo.latestForChange(changeId);
    if (!run) throw new NotFoundException('No finished run yet');
    return summariseRun(run);
  }

  @Get('run-results/latest')
  async latestPerChange(): Promise<RunResult[]> {
    return (await this.repo.latestPerChange()).map(summariseRun);
  }

  @Post('proposed-changes/:changeId/runs')
  @UseGuards(IngestGuard)
  @HttpCode(201)
  async ingest(@Param('changeId') changeId: string, @Body() body: unknown): Promise<RunResult> {
    const parsed = validateNewRun(changeId, body);
    if (!parsed.ok) {
      throw new BadRequestException({ message: 'The run results cannot be saved', errors: parsed.errors });
    }
    return summariseRun(await this.repo.record(parsed.value));
  }
}
