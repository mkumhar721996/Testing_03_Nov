import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PgTestRunRepository } from './pg-test-run.repository';

const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)('PgTestRunRepository (set TEST_DATABASE_URL to run)', () => {
  let pool: Pool;
  let repo: PgTestRunRepository;

  beforeAll(async () => {
    pool = new Pool({ connectionString: url });
    await pool.query(readFileSync(join(__dirname, '../../migrations/006_test_runs.sql'), 'utf8'));
    repo = new PgTestRunRepository(pool);
  });
  afterAll(async () => {
    await pool?.end();
  });

  it('stores a run and its outcome', async () => {
    const id = randomUUID();
    await repo.create({ id, trigger: 'change', ref: 'abc', changeId: '7', repository: 'o/r', status: 'running', startedAt: new Date() });
    expect((await repo.get(id))?.status).toBe('running');
    await repo.finish(id, 'failed', 'web: failed');
    expect(await repo.get(id)).toMatchObject({ status: 'failed', detail: 'web: failed', changeId: '7' });
    expect((await repo.get(id))?.finishedAt).toBeInstanceOf(Date);
  });

  it('answers null for an unknown or malformed id', async () => {
    expect(await repo.get(randomUUID())).toBeNull();
    expect(await repo.get('nope')).toBeNull();
  });
});
