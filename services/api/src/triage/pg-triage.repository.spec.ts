import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PgTriageRepository } from './pg-triage.repository';
import type { TriagedFailure } from './triage.model';

const url = process.env.TEST_DATABASE_URL;
const migration = (name: string) => readFileSync(join(__dirname, '../../migrations', name), 'utf8');

const failure = (over: Partial<TriagedFailure> = {}): TriagedFailure => ({
  testId: 't1',
  title: 'Title t1',
  featureId: 'f1',
  label: 'flaky',
  reruns: 2,
  rerunOutcomes: ['failed', 'passed'],
  ...over,
});

describe.skipIf(!url)('PgTriageRepository (set TEST_DATABASE_URL to run)', () => {
  let pool: Pool;
  let repo: PgTriageRepository;

  beforeAll(async () => {
    pool = new Pool({ connectionString: url });
    await pool.query(migration('006_test_failures.sql'));
    repo = new PgTriageRepository(pool);
  });
  afterAll(async () => {
    await pool?.end();
  });

  it('returns saved rows with label, reruns and rerun outcomes (AC5, AC6)', async () => {
    const runId = randomUUID();
    await repo.saveFailures(runId, [failure()]);
    expect(await repo.listFailures(runId)).toEqual([failure()]);
  });

  it('replaces the labels when the same run is saved twice', async () => {
    const runId = randomUUID();
    await repo.saveFailures(runId, [failure()]);
    await repo.saveFailures(runId, [failure({ label: 'real_defect', rerunOutcomes: ['failed', 'failed'] })]);
    const rows = await repo.listFailures(runId);
    expect(rows).toHaveLength(1);
    expect(rows[0].label).toBe('real_defect');
  });

  it('rejects a label outside the three', async () => {
    await expect(
      repo.saveFailures(randomUUID(), [failure({ label: 'bogus' as TriagedFailure['label'] })]),
    ).rejects.toThrow();
  });
});
