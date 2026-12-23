import { classifyFailure } from './triage.classifier';
import { RERUN_COUNT } from './triage.constants';
import type { FailedTest, RerunOutcome, TriagedFailure } from './triage.model';
import type { ChangedFeatures, TestRerunner } from './triage.ports';
import type { TriageRepository } from './triage.repository';

export interface TriageOutcome {
  failures: TriagedFailure[];
  /** Real defects only; a person logs them in the issue tracker. */
  defectReport: TriagedFailure[];
}

export class TriageService {
  constructor(
    private readonly rerunner: TestRerunner,
    private readonly changedFeatures: ChangedFeatures,
    private readonly repo: TriageRepository,
  ) {}

  async triageRun(runId: string, proposedChangeId: string, failed: FailedTest[]): Promise<TriageOutcome> {
    const changed = await this.changedFeatures.featuresChangedIn(proposedChangeId);
    const failures: TriagedFailure[] = [];
    for (const test of failed) {
      const rerunOutcomes: RerunOutcome[] = [];
      for (let i = 0; i < RERUN_COUNT; i++) rerunOutcomes.push(await this.rerunner.rerun(test));
      failures.push({
        ...test,
        label: classifyFailure({ reruns: rerunOutcomes, featureChanged: changed.has(test.featureId) }),
        reruns: RERUN_COUNT,
        rerunOutcomes,
      });
    }
    await this.repo.saveFailures(runId, failures);
    return { failures, defectReport: failures.filter((f) => f.label === 'real_defect') };
  }
}
