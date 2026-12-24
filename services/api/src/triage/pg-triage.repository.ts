import type { Pool } from 'pg';
import type { FailureLabel, RerunOutcome, TriagedFailure } from './triage.model';
import type { TriageRepository } from './triage.repository';

export class PgTriageRepository implements TriageRepository {
  constructor(private readonly pool: Pool) {}

  async saveFailures(runId: string, failures: TriagedFailure[]): Promise<void> {
    for (const f of failures) {
      await this.pool.query(
        `INSERT INTO test_failures (run_id, test_id, title, feature_id, label, reruns, rerun_outcomes)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (run_id, test_id) DO UPDATE SET
           title = EXCLUDED.title, feature_id = EXCLUDED.feature_id, label = EXCLUDED.label,
           reruns = EXCLUDED.reruns, rerun_outcomes = EXCLUDED.rerun_outcomes`,
        [runId, f.testId, f.title, f.featureId, f.label, f.reruns, f.rerunOutcomes],
      );
    }
  }

  async listFailures(runId: string): Promise<TriagedFailure[]> {
    const { rows } = await this.pool.query<{
      test_id: string;
      title: string;
      feature_id: string;
      label: FailureLabel;
      reruns: number;
      rerun_outcomes: RerunOutcome[];
    }>(
      `SELECT test_id, title, feature_id, label, reruns, rerun_outcomes
       FROM test_failures WHERE run_id = $1 ORDER BY test_id`,
      [runId],
    );
    return rows.map((r) => ({
      testId: r.test_id,
      title: r.title,
      featureId: r.feature_id,
      label: r.label,
      reruns: r.reruns,
      rerunOutcomes: r.rerun_outcomes,
    }));
  }
}
