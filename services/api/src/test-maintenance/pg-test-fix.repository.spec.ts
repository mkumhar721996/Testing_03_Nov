import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PgTestFixRepository } from './pg-test-fix.repository';
import type { NewFix } from './test-fix.repository';

const url = process.env.TEST_DATABASE_URL;
const migration = (name: string) => readFileSync(join(__dirname, '../../migrations', name), 'utf8');

function fresh(): NewFix {
  return {
    fingerprint: randomUUID(),
    file: 'services/api/test/e2e/health.spec.ts',
    line: 6,
    before: "expect(body).toBe('ok')",
    after: "expect(body).toBe('healthy')",
    evidence: { assertion: 'expect(received).toBe(expected)', errorMessage: 'm', failingStep: 's' },
  };
}

describe.skipIf(!url)('PgTestFixRepository (set TEST_DATABASE_URL to run)', () => {
  let pool: Pool;
  let repo: PgTestFixRepository;

  beforeAll(async () => {
    pool = new Pool({ connectionString: url });
    await pool.query(migration('006_test_fix_proposals.sql'));
    repo = new PgTestFixRepository(pool);
  });
  afterAll(async () => {
    await pool?.end();
  });

  it('returns the same proposal for one fingerprint and keeps a decided status (AC11)', async () => {
    const p = fresh();
    const first = await repo.propose(p);
    expect(first.status).toBe('pending');
    expect((await repo.propose(p)).id).toBe(first.id);
    await repo.decide(first.id, 'rejected', 'a1');
    const third = await repo.propose(p);
    expect(third).toMatchObject({ id: first.id, status: 'rejected', decidedBy: 'a1' });
  });

  it('lets only one of two simultaneous decisions win', async () => {
    const { id } = await repo.propose(fresh());
    const results = await Promise.all([repo.decide(id, 'approved', 'a'), repo.decide(id, 'rejected', 'b')]);
    expect(results.filter(Boolean)).toHaveLength(1);
  });

  it('lists by status', async () => {
    const { id } = await repo.propose(fresh());
    expect((await repo.list('pending')).map((f) => f.id)).toContain(id);
    expect((await repo.list('approved')).map((f) => f.id)).not.toContain(id);
  });
});
