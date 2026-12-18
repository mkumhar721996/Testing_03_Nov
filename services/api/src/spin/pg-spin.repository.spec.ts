import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PgPlayerRepository } from '../player/pg-player.repository';
import { STARTING_BALANCE } from '../player/player.constants';
import { PgSpinRepository } from './pg-spin.repository';
import {
  FreeSpinOutOfOrderError,
  NoActiveFreeGamesError,
  type FreeGamesSession,
} from './spin.repository';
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
    await pool.query(migration('006_free_games.sql'));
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

  it('leaves the pool unchanged when the insert fails', async () => {
    const before = await repo.poolAmount(POOL);
    const bad = { ...record(randomUUID()), id: 'not-a-uuid' };
    await expect(
      repo.saveWithJackpot(bad, { pool: POOL, contribution: 0.05, trigger: false }),
    ).rejects.toThrow();
    expect(await repo.poolAmount(POOL)).toBeCloseTo(before, 2);
  });

  describe('free games', () => {
    const HANDOFF = { pool: POOL, contribution: 0, trigger: false };
    const players = () => new PgPlayerRepository(pool);

    async function start(spinsTotal = 10) {
      const id = randomUUID();
      await repo.saveWithJackpot(record(id), HANDOFF, { bet: 5, spinsTotal, multiplier: 2 });
      return id;
    }
    const play = (paid: number, onPlay?: () => void) => (session: FreeGamesSession) => {
      onPlay?.();
      return { paid, record: { ...record(session.playerId), bet: session.bet, totalWin: paid / 2 } };
    };

    it('starts a session with the triggering spin and allows one running session per player', async () => {
      const id = await start();
      expect(await repo.getActiveFreeGames(id)).toMatchObject({ bet: 5, spinsTotal: 10, spinsPlayed: 0, multiplier: 2 });
      await expect(
        repo.saveWithJackpot(record(id), HANDOFF, { bet: 5, spinsTotal: 10, multiplier: 2 }),
      ).rejects.toThrow();
      expect(await repo.findByPlayer(id)).toHaveLength(1);
    });

    it('reads an old spin with null free-game fields', async () => {
      const id = randomUUID();
      await repo.saveWithJackpot(record(id), HANDOFF);
      const [found] = await repo.findByPlayer(id);
      expect(found).toMatchObject({ freeSessionId: null, freeSpinIndex: null, paidWin: null });
    });

    it('charges no bet when a free spin does not win (AC3)', async () => {
      const id = await start();
      const saved = await repo.playFreeSpin(id, 1, play(0));
      expect(saved.balance).toBe(STARTING_BALANCE);
      expect(await players().getBalance(id)).toBe(STARTING_BALANCE);
    });

    it('credits a win in the same transaction and records the spin (AC4)', async () => {
      const id = await start();
      const saved = await repo.playFreeSpin(id, 1, play(10));
      expect(saved.balance).toBe(STARTING_BALANCE + 10);
      expect(await players().getBalance(id)).toBe(STARTING_BALANCE + 10);
      const spins = await repo.findByPlayer(id);
      expect(spins.find((s) => s.freeSpinIndex === 1)).toMatchObject({ paidWin: 10, bet: 5 });
      expect(await repo.getActiveFreeGames(id)).toMatchObject({ spinsPlayed: 1, wonTotal: 10 });
    });

    it('credits an existing balance row (AC4)', async () => {
      const id = await start();
      await repo.playFreeSpin(id, 1, play(10));
      const saved = await repo.playFreeSpin(id, 2, play(4.5));
      expect(saved.balance).toBe(STARTING_BALANCE + 14.5);
    });

    it('plays an index once and replays it without paying twice (AC8)', async () => {
      const id = await start();
      let plays = 0;
      const first = await repo.playFreeSpin(id, 1, play(10, () => plays++));
      const again = await repo.playFreeSpin(id, 1, play(10, () => plays++));
      expect(plays).toBe(1);
      expect(again.replay).toBe(true);
      expect(again.record.id).toBe(first.record.id);
      expect(await players().getBalance(id)).toBe(STARTING_BALANCE + 10);
    });

    it('pays once when the same index is sent concurrently (AC8)', async () => {
      const id = await start();
      const results = await Promise.all([
        repo.playFreeSpin(id, 1, play(10)),
        repo.playFreeSpin(id, 1, play(10)),
      ]);
      expect(results.filter((r) => r.replay)).toHaveLength(1);
      expect(await players().getBalance(id)).toBe(STARTING_BALANCE + 10);
    });

    it('rejects an out-of-order index and writes nothing (AC9)', async () => {
      const id = await start();
      for (const i of [1, 2, 3]) await repo.playFreeSpin(id, i, play(0));
      await expect(repo.playFreeSpin(id, 6, play(10))).rejects.toBeInstanceOf(FreeSpinOutOfOrderError);
      expect(await repo.getActiveFreeGames(id)).toMatchObject({ spinsPlayed: 3 });
      expect(await players().getBalance(id)).toBe(STARTING_BALANCE);
    });

    it('rolls everything back when the play callback throws', async () => {
      const id = await start();
      await expect(
        repo.playFreeSpin(id, 1, () => {
          throw new Error('boom');
        }),
      ).rejects.toThrow('boom');
      expect(await repo.getActiveFreeGames(id)).toMatchObject({ spinsPlayed: 0 });
    });

    it('rejects a free spin with no running session', async () => {
      await expect(repo.playFreeSpin(randomUUID(), 1, play(0))).rejects.toBeInstanceOf(NoActiveFreeGamesError);
    });

    it('completes the session on the last spin (AC6)', async () => {
      const id = await start(2);
      await repo.playFreeSpin(id, 1, play(0));
      const last = await repo.playFreeSpin(id, 2, play(0));
      expect(last.session.completedAt).toBeInstanceOf(Date);
      expect(await repo.getActiveFreeGames(id)).toBeNull();
      await expect(repo.playFreeSpin(id, 3, play(0))).rejects.toBeInstanceOf(NoActiveFreeGamesError);
    });

    it('keeps a win credited while the client is gone in the balance (AC10)', async () => {
      const id = await start();
      for (let i = 1; i <= 6; i++) await repo.playFreeSpin(id, i, play(0));
      const start7 = await players().getBalance(id);
      await repo.playFreeSpin(id, 7, play(14));
      expect(await players().getBalance(id)).toBe(start7 + 14);
      expect(await repo.getActiveFreeGames(id)).toMatchObject({ spinsPlayed: 7, wonTotal: 14 });
    });
  });
});
