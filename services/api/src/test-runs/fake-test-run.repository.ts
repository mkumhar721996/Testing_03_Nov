import type { RunStatus, TestRun } from './test-run.model';
import type { TestRunRepository } from './test-run.repository';

export class FakeTestRunRepository implements TestRunRepository {
  readonly runs = new Map<string, TestRun>();

  async create(run: TestRun): Promise<void> {
    this.runs.set(run.id, { ...run });
  }

  async finish(id: string, status: Exclude<RunStatus, 'running'>, detail?: string): Promise<void> {
    const run = this.runs.get(id);
    if (run) this.runs.set(id, { ...run, status, detail, finishedAt: new Date() });
  }

  async get(id: string): Promise<TestRun | null> {
    const run = this.runs.get(id);
    return run ? { ...run } : null;
  }

  async failInterrupted(): Promise<number> {
    let n = 0;
    for (const run of this.runs.values()) {
      if (run.status === 'running') {
        await this.finish(run.id, 'errored', 'interrupted');
        n++;
      }
    }
    return n;
  }
}
