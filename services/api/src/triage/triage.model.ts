export type FailureLabel = 'real_defect' | 'flaky' | 'outdated';
export type RerunOutcome = 'passed' | 'failed';

export interface FailedTest {
  testId: string;
  title: string;
  featureId: string;
}

export interface TriagedFailure extends FailedTest {
  label: FailureLabel;
  reruns: number;
  rerunOutcomes: RerunOutcome[];
}
