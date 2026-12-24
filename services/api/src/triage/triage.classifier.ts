import type { FailureLabel, RerunOutcome } from './triage.model';

/** Any passing rerun wins (flaky); otherwise a changed feature means the test is outdated. */
export function classifyFailure(input: {
  reruns: readonly RerunOutcome[];
  featureChanged: boolean;
}): FailureLabel {
  if (input.reruns.length === 0) {
    throw new Error('A failure cannot be labelled before it has been rerun');
  }
  if (input.reruns.includes('passed')) return 'flaky';
  return input.featureChanged ? 'outdated' : 'real_defect';
}
