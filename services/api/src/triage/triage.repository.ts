import type { TriagedFailure } from './triage.model';

export const TRIAGE_REPOSITORY = Symbol('TRIAGE_REPOSITORY');

export interface TriageRepository {
  /** Replaces the stored label of any failure already saved for the run. */
  saveFailures(runId: string, failures: TriagedFailure[]): Promise<void>;
  listFailures(runId: string): Promise<TriagedFailure[]>;
}
