import type { TriagedFailure } from './triage.model';
import type { TriageRepository } from './triage.repository';

export class FakeTriageRepository implements TriageRepository {
  private readonly rows = new Map<string, Map<string, TriagedFailure>>();

  async saveFailures(runId: string, failures: TriagedFailure[]): Promise<void> {
    const run = this.rows.get(runId) ?? new Map<string, TriagedFailure>();
    for (const f of failures) run.set(f.testId, { ...f, rerunOutcomes: [...f.rerunOutcomes] });
    this.rows.set(runId, run);
  }

  async listFailures(runId: string): Promise<TriagedFailure[]> {
    return [...(this.rows.get(runId)?.values() ?? [])];
  }
}
