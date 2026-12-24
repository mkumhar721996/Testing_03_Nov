import { resolve } from 'node:path';
import { Module } from '@nestjs/common';
import { Pool } from 'pg';
import { PgTestFixRepository } from './test-maintenance/pg-test-fix.repository';
import { FileSystemTestFileAccess, TEST_FILE_ACCESS } from './test-maintenance/test-file.access';
import { TEST_FIX_REPOSITORY } from './test-maintenance/test-fix.repository';
import { TestMaintenanceController } from './test-maintenance/test-maintenance.controller';
import { ARTIFACTS_BASE_URL, TestMaintenanceService } from './test-maintenance/test-maintenance.service';
import { CapacityController } from './capacity/capacity.controller';
import { CAPACITY_REPOSITORY } from './capacity/capacity.repository';
import { CapacityService } from './capacity/capacity.service';
import { PgCapacityRepository } from './capacity/pg-capacity.repository';
import { HealthController } from './health/health.controller';
import { BalanceController } from './player/balance.controller';
import { PgPlayerRepository } from './player/pg-player.repository';
import { PLAYER_REPOSITORY } from './player/player.repository';
import { PLACEHOLDER_JACKPOT_POLICY } from './spin/jackpot.handoff';
import { PgSpinRepository } from './spin/pg-spin.repository';
import { generateGrid } from './spin/reel.generator';
import { SpinController } from './spin/spin.controller';
import { AdminGuard } from './technicians/admin.guard';
import { PgTechnicianRepository } from './technicians/pg-technician.repository';
import { TECHNICIAN_REPOSITORY } from './technicians/technician.repository';
import { TestRunsModule } from './test-runs/test-runs.module';
import { TechniciansController } from './technicians/technicians.controller';
import { IngestGuard } from './test-runs/ingest.guard';
import { PgRunResultRepository } from './test-runs/pg-run-result.repository';
import { RUN_RESULT_REPOSITORY } from './test-runs/run-result.repository';
import { RunResultsController } from './test-runs/run-results.controller';
import { PgTriageRepository } from './triage/pg-triage.repository';
import { TriageController } from './triage/triage.controller';
import { TRIAGE_REPOSITORY } from './triage/triage.repository';
import { GRID_GENERATOR, JACKPOT_POLICY, SPIN_REPOSITORY, SpinService } from './spin/spin.service';

@Module({
  imports: [TestRunsModule],
  controllers: [
    HealthController,
    SpinController,
    BalanceController,
    CapacityController,
    TechniciansController,
    TestMaintenanceController,
    TriageController,
    RunResultsController,
  ],
  providers: [
    AdminGuard,
    IngestGuard,
    TestMaintenanceService,
    { provide: ARTIFACTS_BASE_URL, useFactory: () => process.env.TEST_ARTIFACTS_BASE_URL ?? '' },
    {
      provide: TEST_FILE_ACCESS,
      useFactory: () =>
        new FileSystemTestFileAccess(process.env.TEST_MAINTENANCE_REPO_ROOT ?? resolve(__dirname, '../../..')),
    },
    {
      provide: TEST_FIX_REPOSITORY,
      useFactory: () => {
        if (!process.env.DATABASE_URL) {
          throw new Error('DATABASE_URL is required to hold proposed test fixes');
        }
        return new PgTestFixRepository(new Pool({ connectionString: process.env.DATABASE_URL }));
      },
    },
    {
      provide: RUN_RESULT_REPOSITORY,
      useFactory: () => {
        if (!process.env.DATABASE_URL) {
          throw new Error('DATABASE_URL is required to hold test run results');
        }
        return new PgRunResultRepository(new Pool({ connectionString: process.env.DATABASE_URL }));
      },
    },
    CapacityService,
    {
      provide: CAPACITY_REPOSITORY,
      useFactory: () => {
        if (!process.env.DATABASE_URL) {
          throw new Error('DATABASE_URL is required to hold visit limits and bookings');
        }
        return new PgCapacityRepository(new Pool({ connectionString: process.env.DATABASE_URL }));
      },
    },
    {
      provide: TECHNICIAN_REPOSITORY,
      useFactory: () => {
        if (!process.env.DATABASE_URL) {
          throw new Error('DATABASE_URL is required to hold technicians');
        }
        return new PgTechnicianRepository(new Pool({ connectionString: process.env.DATABASE_URL }));
      },
    },
    {
      provide: TRIAGE_REPOSITORY,
      useFactory: () => {
        if (!process.env.DATABASE_URL) {
          throw new Error('DATABASE_URL is required to hold labelled test failures');
        }
        return new PgTriageRepository(new Pool({ connectionString: process.env.DATABASE_URL }));
      },
    },
    {
      provide: PLAYER_REPOSITORY,
      useFactory: () => {
        if (!process.env.DATABASE_URL) {
          throw new Error('DATABASE_URL is required to hold player balances');
        }
        return new PgPlayerRepository(new Pool({ connectionString: process.env.DATABASE_URL }));
      },
    },
    SpinService,
    {
      provide: SPIN_REPOSITORY,
      useFactory: () => {
        if (!process.env.DATABASE_URL) {
          throw new Error('DATABASE_URL is required to record spins');
        }
        return new PgSpinRepository(new Pool({ connectionString: process.env.DATABASE_URL }));
      },
    },
    { provide: JACKPOT_POLICY, useValue: PLACEHOLDER_JACKPOT_POLICY },
    { provide: GRID_GENERATOR, useValue: generateGrid },
  ],
})
export class AppModule {}
