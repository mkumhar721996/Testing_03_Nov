import type { FailedTest, RerunOutcome } from './triage.model';

export const TEST_RERUNNER = Symbol('TEST_RERUNNER');
export const CHANGED_FEATURES = Symbol('CHANGED_FEATURES');

/** Runs one failed test once more. */
export interface TestRerunner {
  rerun(failure: FailedTest): Promise<RerunOutcome>;
}

/** The feature ids a proposed change touched. */
export interface ChangedFeatures {
  featuresChangedIn(proposedChangeId: string): Promise<ReadonlySet<string>>;
}
