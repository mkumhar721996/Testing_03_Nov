import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PgBetLimitsRepository } from './pg-bet-limits.repository';

const url = process.env.TEST_DATABASE_URL;
const migration = (name: string) => readFileSync(join(__dirname, '../../migrations', name), 'utf8');

describe.skipIf(!url)('PgBetLimitsRepository (set TEST_DATABASE_URL to run)', () => {
  let pool: Pool;
  let repo: PgBetLimitsRepository;

  beforeAll(async () => {
    pool = new Pool({ connectionString: url });
    await pool.query(migration('006_bet_limits.sql'));
    repo = new PgBetLimitsRepository(pool);
  });
  afterAll(async () => {
    await pool?.end();
  });

  it('means no restriction when there is no row', async () => {
    await pool.query('DELETE FROM bet_limits');
    expect(await repo.getLimits()).toEqual({ min: null, max: null });
  });

  it('reads the stored minimum and maximum', async () => {
    await pool.query('DELETE FROM bet_limits');
    await pool.query('INSERT INTO bet_limits (min_bet, max_bet) VALUES (2, 5)');
    expect(await repo.getLimits()).toEqual({ min: 2, max: 5 });
    await pool.query('DELETE FROM bet_limits');
  });
});
