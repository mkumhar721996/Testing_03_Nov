import type { NewRun, StoredRun } from './test-run.model';

export const TEST_RUN_REPOSITORY = Symbol('TEST_RUN_REPOSITORY');

export interface TestRunRepository {
  /** Stores the run with its stories and criteria in one transaction. */
  record(input: NewRun): Promise<StoredRun>;
  /** The newest run of the proposed change, or null when it has none. */
  latestForChange(changeId: string): Promise<StoredRun | null>;
  /** One run per proposed change (its newest), newest first. */
  latestPerChange(): Promise<StoredRun[]>;
}
