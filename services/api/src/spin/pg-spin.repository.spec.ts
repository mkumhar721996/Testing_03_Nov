import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PgPlayerRepository } from '../player/pg-player.repository';
import { PgSpinRepository } from './pg-spin.repository';
import { InsufficientBalanceError } from './spin.repository';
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
    await pool.query(migration('003_players.sql'));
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

  it('counts concurrent contributions exactly once', async () => {
    const before = await repo.poolAmount(POOL);
    const handoff = { pool: POOL, contribution: 0.05, trigger: false };
    await Promise.all([
      repo.saveWithJackpot(record(randomUUID()), handoff),
      repo.saveWithJackpot(record(randomUUID()), handoff),
    ]);
    expect(await repo.poolAmount(POOL)).toBeCloseTo(before + 0.1, 2);
  });

  describe('settlement', () => {
    const settle = (playerId: string, bet: number, totalWin: number) =>
      repo.saveWithJackpot(
        { ...record(playerId), bet, totalWin },
        { pool: POOL, contribution: 0, trigger: false },
      );

    it('deducts the stake with no win (AC1, AC8)', async () => {
      const id = randomUUID();
      await settle(id, 2, 0);
      expect(await new PgPlayerRepository(pool).getBalance(id)).toBe(98);
    });

    it('adds the win after the stake (AC2)', async () => {
      const id = randomUUID();
      await settle(id, 2, 10);
      expect(await new PgPlayerRepository(pool).getBalance(id)).toBe(108);
    });

    it('applies two sequential rounds once each (AC3)', async () => {
      const id = randomUUID();
      await settle(id, 2, 0);
      await settle(id, 2, 10);
      expect(await new PgPlayerRepository(pool).getBalance(id)).toBe(106);
    });

    it('applies two concurrent rounds once each (AC3)', async () => {
      const id = randomUUID();
      await settle(id, 2, 0);
      await Promise.all([settle(id, 2, 10), settle(id, 3, 5)]);
      expect(await new PgPlayerRepository(pool).getBalance(id)).toBe(98 - 2 + 10 - 3 + 5);
    });

    it('refuses a stake above the balance and keeps record, pool and balance (AC5)', async () => {
      const before = await repo.poolAmount(POOL);
      const poor = randomUUID();
      await pool.query('INSERT INTO players (id, balance) VALUES ($1, 4)', [poor]);
      await expect(
        repo.saveWithJackpot({ ...record(poor), bet: 5 }, { pool: POOL, contribution: 0.05, trigger: false }),
      ).rejects.toBeInstanceOf(InsufficientBalanceError);
      expect(await new PgPlayerRepository(pool).getBalance(poor)).toBe(4);
      expect(await repo.findByPlayer(poor)).toHaveLength(0);
      expect(await repo.poolAmount(POOL)).toBeCloseTo(before, 2);
    });

    it('plays a bet equal to the balance (AC7)', async () => {
      const id = randomUUID();
      await pool.query('INSERT INTO players (id, balance) VALUES ($1, 5)', [id]);
      await settle(id, 5, 0);
      expect(await new PgPlayerRepository(pool).getBalance(id)).toBe(0);
    });

    it('leaves the balance unchanged when the insert fails (AC3)', async () => {
      const id = randomUUID();
      await settle(id, 2, 0);
      await expect(
        repo.saveWithJackpot({ ...record(id), id: 'not-a-uuid' }, { pool: POOL, contribution: 0, trigger: false }),
      ).rejects.toThrow();
      expect(await new PgPlayerRepository(pool).getBalance(id)).toBe(98);
    });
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
