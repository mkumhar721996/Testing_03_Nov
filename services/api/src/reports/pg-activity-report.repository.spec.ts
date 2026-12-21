import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Grid } from '../spin/spin.constants';
import { evaluateSpin } from '../spin/spin.evaluator';
import { PgActivityReportRepository } from './pg-activity-report.repository';

const url = process.env.TEST_DATABASE_URL;
const migration = (name: string) => readFileSync(join(__dirname, '../../migrations', name), 'utf8');

const losingGrid = [0, 1, 2].map(() => Array(5).fill('S1')) as Grid;

describe.skipIf(!url)('PgActivityReportRepository (set TEST_DATABASE_URL to run)', () => {
  let pool: Pool;
  let repo: PgActivityReportRepository;

  beforeAll(async () => {
    pool = new Pool({ connectionString: url });
    await pool.query(migration('001_spin_records.sql'));
    await pool.query(migration('002_spin_total_win.sql'));
    await pool.query(migration('003_players.sql'));
    // A player that exists before 006 runs must stay readable and belong to no operator.
    legacyPlayer = randomUUID();
    await pool.query('INSERT INTO players (id, balance) VALUES ($1, 10)', [legacyPlayer]);
    await pool.query(migration('006_player_operator.sql'));
    repo = new PgActivityReportRepository(pool);
  });
  afterAll(async () => {
    await pool?.end();
  });

  let legacyPlayer: string;

  async function player(operatorId: string | null): Promise<string> {
    const id = randomUUID();
    await pool.query('INSERT INTO players (id, balance, operator_id) VALUES ($1, 100, $2)', [id, operatorId]);
    return id;
  }

  async function spin(
    playerId: string,
    at: string,
    opts: { totalWin?: number | null; jackpot?: boolean; grid?: Grid; bet?: number } = {},
  ) {
    await pool.query(
      `INSERT INTO spin_records (id, player_id, bet, grid, total_win, jackpot_trigger, spun_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        randomUUID(),
        playerId,
        opts.bet ?? 5,
        JSON.stringify(opts.grid ?? losingGrid),
        opts.totalWin === undefined ? 0 : opts.totalWin,
        opts.jackpot ?? false,
        at,
      ],
    );
  }

  it('counts only the operator own players (AC1, AC4)', async () => {
    const opA = randomUUID();
    const opB = randomUUID();
    const a1 = await player(opA);
    const a2 = await player(opA);
    const b1 = await player(opB);
    await spin(a1, '2026-12-02T10:00:00Z');
    await spin(a1, '2026-12-02T11:00:00Z');
    await spin(a2, '2026-12-03T10:00:00Z');
    await spin(b1, '2026-12-03T10:00:00Z', { totalWin: 500, jackpot: true });
    expect(await repo.activity(opA, '2026-12-01', '2026-12-07')).toMatchObject({
      spins: 3,
      activePlayers: 2,
      winsAmount: 0,
      jackpotHits: 0,
    });
  });

  it('sums wins, winning spins and jackpot hits, recomputing legacy rows (AC2, AC3, AC5)', async () => {
    const op = randomUUID();
    const p = await player(op);
    await spin(p, '2026-12-02T10:00:00Z', { totalWin: 12.5 });
    await spin(p, '2026-12-02T11:00:00Z', { totalWin: 0, jackpot: true });
    await spin(p, '2026-12-02T12:00:00Z', { totalWin: null });
    const legacyWin = evaluateSpin(losingGrid, 5).totalWin;
    const figures = await repo.activity(op, '2026-12-02', '2026-12-02');
    expect(figures.spins).toBe(3);
    expect(figures.jackpotHits).toBe(1);
    expect(figures.winsAmount).toBeCloseTo(12.5 + legacyWin, 2);
    expect(figures.winningSpins).toBe(legacyWin > 0 ? 2 : 1);
  });

  it('includes both end days and excludes the days around them (AC7)', async () => {
    const op = randomUUID();
    const p = await player(op);
    for (const at of [
      '2026-11-30T23:58:00Z',
      '2026-12-01T00:04:00Z',
      '2026-12-04T21:47:00Z',
      '2026-12-07T23:59:30Z',
      '2026-12-08T00:01:00Z',
    ]) {
      await spin(p, at);
    }
    expect((await repo.activity(op, '2026-12-01', '2026-12-07')).spins).toBe(3);
    expect((await repo.activity(op, '2026-12-04', '2026-12-04')).spins).toBe(1);
  });

  it('returns zero for every figure when there is no activity (AC10)', async () => {
    expect(await repo.activity(randomUUID(), '2026-12-01', '2026-12-07')).toEqual({
      spins: 0,
      winsAmount: 0,
      winningSpins: 0,
      activePlayers: 0,
      jackpotHits: 0,
    });
  });

  it('keeps a player from before the migration readable and out of every report', async () => {
    const { rows } = await pool.query('SELECT operator_id FROM players WHERE id = $1', [legacyPlayer]);
    expect(rows[0].operator_id).toBeNull();
    await spin(legacyPlayer, '2026-12-02T10:00:00Z');
    const op = randomUUID();
    expect((await repo.activity(op, '2026-12-01', '2026-12-07')).spins).toBe(0);
  });
});
