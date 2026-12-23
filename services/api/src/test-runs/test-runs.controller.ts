import { BadRequestException, Body, Controller, Get, HttpCode, Inject, NotFoundException, Param, Post, UseGuards } from '@nestjs/common';
import { IngestGuard } from './ingest.guard';
import type { RunResult } from './test-run.model';
import { TEST_RUN_REPOSITORY, type TestRunRepository } from './test-run.repository';
import { summariseRun } from './test-run.summary';
import { validateNewRun } from './test-run.validation';

/** Reads are open until the auth story lands; ingest is for the test agent only. */
@Controller()
export class TestRunsController {
  constructor(@Inject(TEST_RUN_REPOSITORY) private readonly repo: TestRunRepository) {}

  @Get('proposed-changes/:changeId/runs/latest')
  async latest(@Param('changeId') changeId: string): Promise<RunResult> {
    const run = await this.repo.latestForChange(changeId);
    if (!run) throw new NotFoundException('No finished run yet');
    return summariseRun(run);
  }

  @Get('test-runs/latest')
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
