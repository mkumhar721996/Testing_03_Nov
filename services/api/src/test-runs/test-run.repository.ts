import type { RunStatus, TestRun } from './test-run.model';

export interface TestRunRepository {
  create(run: TestRun): Promise<void>;
  finish(id: string, status: Exclude<RunStatus, 'running'>, detail?: string): Promise<void>;
  get(id: string): Promise<TestRun | null>;
  /** Marks every run still `running` as errored (a crash left it behind); returns how many. */
  failInterrupted(): Promise<number>;
}

export const TEST_RUN_REPOSITORY = Symbol('TEST_RUN_REPOSITORY');
