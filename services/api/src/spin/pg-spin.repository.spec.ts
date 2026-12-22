import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PgSpinRepository } from './pg-spin.repository';
import type { Grid } from './spin.constants';
import { evaluateSpin } from './spin.evaluator';
import type { SpinRecord } from './spin.record';

const url = process.env.TEST_DATABASE_URL;
const POOL = 'test-pool';

function record(playerId: string): SpinRecord {
  const grid = [0, 1, 2].map(() => Array(5).fill('S1')) as Grid;
  return {
    id: randomUUID(),
    playerId,
    bet: 5,
    grid,
    totalWin: 0,
    balanceAfter: 95,
    jackpotTrigger: false,
    spunAt: new Date(),
  };
}

const migration = (name: string) => readFileSync(join(__dirname, '../../migrations', name), 'utf8');

describe.skipIf(!url)('PgSpinRepository (set TEST_DATABASE_URL to run)', () => {
  let pool: Pool;
  let repo: PgSpinRepository;

  beforeAll(async () => {
    pool = new Pool({ connectionString: url });
    await pool.query(migration('001_spin_records.sql'));
    await pool.query(migration('002_spin_total_win.sql'));
    await pool.query(migration('006_round_history.sql'));
    await pool.query(
      'INSERT INTO jackpot_pools (pool) VALUES ($1) ON CONFLICT DO NOTHING',
      [POOL],
    );
    repo = new PgSpinRepository(pool);
  });
  afterAll(async () => {
    await pool?.end();
  });

  it('stores and reads back a record with its trigger flag', async () => {
    const playerId = randomUUID();
    const rec = { ...record(playerId), jackpotTrigger: true };
    await repo.saveWithJackpot(rec, { pool: POOL, contribution: 0, trigger: true });
    const [found] = await repo.findByPlayer(playerId);
    expect(found).toMatchObject({ playerId, bet: 5, grid: rec.grid, jackpotTrigger: true });
    expect(found.spunAt).toBeInstanceOf(Date);
  });

  it('stores and reads back bet, grid and total win (AC11)', async () => {
    const playerId = randomUUID();
    const rec = { ...record(playerId), totalWin: 12.5 };
    await repo.saveWithJackpot(rec, { pool: POOL, contribution: 0, trigger: false });
    const [found] = await repo.findByPlayer(playerId);
    expect(found).toMatchObject({ bet: 5, grid: rec.grid, totalWin: 12.5 });
  });

  it('reads a legacy row without total_win by recomputing it, and 002 is idempotent', async () => {
    const playerId = randomUUID();
    const grid = [0, 1, 2].map(() => Array(5).fill('S3')) as Grid;
    await pool.query(
      `INSERT INTO spin_records (id, player_id, bet, grid, jackpot_trigger)
       VALUES ($1, $2, 5, $3, false)`,
      [randomUUID(), playerId, JSON.stringify(grid)],
    );
    await pool.query(migration('002_spin_total_win.sql'));
    const [found] = await repo.findByPlayer(playerId);
    expect(found.totalWin).toBe(evaluateSpin(found.grid, found.bet).totalWin);
  });

  it('returns only the 20 newest rounds, newest first, with balance after (round history AC3, AC4, AC7)', async () => {
    const playerId = randomUUID();
    const start = Date.now();
    for (let i = 0; i < 21; i++) {
      await repo.saveWithJackpot(
        { ...record(playerId), balanceAfter: 100 - i, spunAt: new Date(start + i * 1000) },
        { pool: POOL, contribution: 0, trigger: false },
      );
    }
    const recent = await repo.findRecentByPlayer(playerId, 20);
    expect(recent).toHaveLength(20);
    expect(recent[0].balanceAfter).toBe(80);
    expect(recent[19].balanceAfter).toBe(99);
  });

  it('reads a legacy row without balance_after as null, and 006 is idempotent', async () => {
    const playerId = randomUUID();
    await pool.query(
      `INSERT INTO spin_records (id, player_id, bet, grid, jackpot_trigger)
       VALUES ($1, $2, 5, $3, false)`,
      [randomUUID(), playerId, JSON.stringify(record(playerId).grid)],
    );
    await pool.query(migration('006_round_history.sql'));
    const [found] = await repo.findRecentByPlayer(playerId, 20);
    expect(found.balanceAfter).toBeNull();
  });

  it('counts concurrent contributions exactly once', async () => {
    const before = await repo.poolAmount(POOL);
    const handoff = { pool: POOL, contribution: 0.05, trigger: false };
    await Promise.all([
      repo.saveWithJackpot(record(randomUUID()), handoff),
      repo.saveWithJackpot(record(randomUUID()), handoff),
    ]);
    expect(await repo.poolAmount(POOL)).toBeCloseTo(before + 0.1, 2);
  });

  it('leaves the pool unchanged when the insert fails', async () => {
    const before = await repo.poolAmount(POOL);
    const bad = { ...record(randomUUID()), id: 'not-a-uuid' };
    await expect(
      repo.saveWithJackpot(bad, { pool: POOL, contribution: 0.05, trigger: false }),
    ).rejects.toThrow();
    expect(await repo.poolAmount(POOL)).toBeCloseTo(before, 2);
  });
});
