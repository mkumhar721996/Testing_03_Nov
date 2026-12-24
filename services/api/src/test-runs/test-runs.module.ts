import { Module } from '@nestjs/common';
import { Pool } from 'pg';
import { CHANGE_OUTCOME_POSTER } from './change-outcome.poster';
import { ENVIRONMENT_PROVISIONER } from './environment.provisioner';
import { GithubChangeOutcomePoster } from './github-change-outcome.poster';
import { PgEnvironmentProvisioner } from './pg-environment.provisioner';
import { PgTestRunRepository } from './pg-test-run.repository';
import { ProcessSuiteRunner } from './process-suite.runner';
import { RunRequestGuard } from './run-request.guard';
import { SUITE_RUNNER } from './suite.runner';
import { TEST_RUN_REPOSITORY } from './test-run.repository';
import { TestRunService } from './test-run.service';
import { TestRunsController } from './test-runs.controller';

@Module({
  controllers: [TestRunsController],
  providers: [
    RunRequestGuard,
    TestRunService,
    {
      provide: TEST_RUN_REPOSITORY,
      useFactory: () => {
        if (!process.env.DATABASE_URL) {
          throw new Error('DATABASE_URL is required to hold test runs');
        }
        return new PgTestRunRepository(new Pool({ connectionString: process.env.DATABASE_URL }));
      },
    },
    { provide: ENVIRONMENT_PROVISIONER, useFactory: () => new PgEnvironmentProvisioner() },
    { provide: SUITE_RUNNER, useFactory: () => new ProcessSuiteRunner() },
    { provide: CHANGE_OUTCOME_POSTER, useFactory: () => new GithubChangeOutcomePoster() },
  ],
})
export class TestRunsModule {}
