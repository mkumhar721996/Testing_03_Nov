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
    await pool.query(migration('006_spin_collected.sql'));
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

  describe('collectWin', () => {
    const handoff = { pool: POOL, contribution: 0, trigger: false };
    async function winner(balance = 120, totalWin = 10) {
      const playerId = randomUUID();
      await pool.query('INSERT INTO players (id, balance) VALUES ($1, $2)', [playerId, balance]);
      const rec = { ...record(playerId), totalWin };
      await repo.saveWithJackpot(rec, handoff);
      return { playerId, id: rec.id };
    }
    const balanceOf = async (id: string) =>
      Number((await pool.query('SELECT balance FROM players WHERE id = $1', [id])).rows[0].balance);

    it('credits the win to the balance (AC1)', async () => {
      const { playerId, id } = await winner();
      expect(await repo.collectWin(playerId, id)).toEqual({
        status: 'credited',
        credited: 10,
        balance: 130,
      });
    });

    it('creates the player row from the starting balance when none exists', async () => {
      const playerId = randomUUID();
      const rec = { ...record(playerId), totalWin: 10 };
      await repo.saveWithJackpot(rec, handoff);
      expect(await repo.collectWin(playerId, rec.id)).toMatchObject({ status: 'credited', balance: 110 });
    });

    it('credits once for repeat and concurrent requests (AC3)', async () => {
      const { playerId, id } = await winner();
      const rs = await Promise.all([repo.collectWin(playerId, id), repo.collectWin(playerId, id)]);
      expect(rs.filter((r) => r.status === 'credited')).toHaveLength(1);
      expect(rs.filter((r) => r.status === 'already-collected')).toHaveLength(1);
      expect(await repo.collectWin(playerId, id)).toEqual({ status: 'already-collected', balance: 130 });
      expect(await balanceOf(playerId)).toBe(130);
    });

    it('rolls back and leaves the win collectable when the credit fails (AC2)', async () => {
      const { playerId, id } = await winner();
      const failingPool = {
        connect: async () => {
          const client = await pool.connect();
          const query = client.query.bind(client) as (...a: unknown[]) => Promise<unknown>;
          client.query = ((text: unknown, ...rest: unknown[]) => {
            if (typeof text === 'string' && text.includes('INSERT INTO players')) {
              return Promise.reject(new Error('credit failed'));
            }
            return query(text, ...rest);
          }) as typeof client.query;
          return client;
        },
      } as unknown as Pool;
      await expect(new PgSpinRepository(failingPool).collectWin(playerId, id)).rejects.toThrow();
      expect(await balanceOf(playerId)).toBe(120);
      expect(await repo.collectWin(playerId, id)).toMatchObject({ status: 'credited' });
    });

    it('does not find another player, an unknown id or a zero win', async () => {
      const { playerId, id } = await winner();
      const zero = await winner(120, 0);
      expect(await repo.collectWin(randomUUID(), id)).toEqual({ status: 'not-found' });
      expect(await repo.collectWin(playerId, randomUUID())).toEqual({ status: 'not-found' });
      expect(await repo.collectWin(zero.playerId, zero.id)).toEqual({ status: 'not-found' });
      expect(await balanceOf(playerId)).toBe(120);
    });

    it('treats rows that existed before migration 006 as already collected', async () => {
      await pool.query('ALTER TABLE spin_records DROP COLUMN IF EXISTS collected_at');
      const playerId = randomUUID();
      const oldId = randomUUID();
      await pool.query('INSERT INTO players (id, balance) VALUES ($1, 120)', [playerId]);
      await pool.query(
        `INSERT INTO spin_records (id, player_id, bet, grid, total_win, jackpot_trigger)
         VALUES ($1, $2, 5, $3, 10, false)`,
        [oldId, playerId, JSON.stringify(record(playerId).grid)],
      );
      await pool.query(migration('006_spin_collected.sql'));
      await pool.query(migration('006_spin_collected.sql'));
      expect(await repo.collectWin(playerId, oldId)).toEqual({ status: 'already-collected', balance: 120 });
      expect((await repo.findByPlayer(playerId))[0].totalWin).toBe(10);
      const fresh = { ...record(playerId), totalWin: 10 };
      await repo.saveWithJackpot(fresh, handoff);
      expect(await repo.collectWin(playerId, fresh.id)).toMatchObject({ status: 'credited' });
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
