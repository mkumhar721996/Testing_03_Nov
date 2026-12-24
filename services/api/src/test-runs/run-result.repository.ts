import type { NewRun, StoredRun } from './run-result.model';

export const RUN_RESULT_REPOSITORY = Symbol('RUN_RESULT_REPOSITORY');

export interface RunResultRepository {
  /** Stores the run with its stories and criteria in one transaction. */
  record(input: NewRun): Promise<StoredRun>;
  /** The newest run of the proposed change, or null when it has none. */
  latestForChange(changeId: string): Promise<StoredRun | null>;
  /** One run per proposed change (its newest), newest first. */
  latestPerChange(): Promise<StoredRun[]>;
}
