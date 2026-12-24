import type { Pool } from 'pg';
import type { RunStatus, RunTrigger, TestRun } from './test-run.model';
import type { TestRunRepository } from './test-run.repository';

interface Row {
  id: string;
  trigger: RunTrigger;
  ref: string;
  change_id: string | null;
  repository: string | null;
  status: RunStatus;
  started_at: Date;
  finished_at: Date | null;
  detail: string | null;
}

export class PgTestRunRepository implements TestRunRepository {
  constructor(private readonly pool: Pool) {}

  async create(run: TestRun): Promise<void> {
    await this.pool.query(
      `INSERT INTO test_runs (id, trigger, ref, change_id, repository, status, started_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [run.id, run.trigger, run.ref, run.changeId ?? null, run.repository ?? null, run.status, run.startedAt],
    );
  }

  async finish(id: string, status: Exclude<RunStatus, 'running'>, detail?: string): Promise<void> {
    await this.pool.query(
      `UPDATE test_runs SET status = $2, detail = $3, finished_at = now() WHERE id = $1 AND status = 'running'`,
      [id, status, detail ?? null],
    );
  }

  async get(id: string): Promise<TestRun | null> {
    // A malformed id can never match a uuid.
    if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
    const { rows } = await this.pool.query<Row>('SELECT * FROM test_runs WHERE id = $1', [id]);
    if (!rows.length) return null;
    const r = rows[0];
    return {
      id: r.id,
      trigger: r.trigger,
      ref: r.ref,
      changeId: r.change_id ?? undefined,
      repository: r.repository ?? undefined,
      status: r.status,
      startedAt: r.started_at,
      finishedAt: r.finished_at ?? undefined,
      detail: r.detail ?? undefined,
    };
  }

  async failInterrupted(): Promise<number> {
    const res = await this.pool.query(
      `UPDATE test_runs SET status = 'errored', detail = 'interrupted', finished_at = now() WHERE status = 'running'`,
    );
    return res.rowCount ?? 0;
  }
}
