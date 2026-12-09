import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PgSpinRepository } from './pg-spin.repository';
import type { Grid } from './spin.constants';
import { evaluateSpin } from './spin.evaluator';
import { InsufficientBalanceError, type SettleInput } from './spin.repository';

const url = process.env.TEST_DATABASE_URL;
const POOL = 'test-pool';

const LOSING: Grid = [0, 1, 2].map(() => ['S2', 'S3', 'S4', 'S5', 'S6']) as Grid;
const WINNING: Grid = [
  ['S3', 'S3', 'S3', 'S5', 'S6'],
  ['S2', 'S4', 'S5', 'S7', 'S8'],
  ['S4', 'S5', 'S6', 'S8', 'S9'],
];

function input(playerId: string, over: Partial<SettleInput> = {}): SettleInput {
  const grid = over.grid ?? LOSING;
  const bet = over.bet ?? 5;
  return {
    spinId: randomUUID(),
    playerId,
    bet,
    grid,
    evaluation: evaluateSpin(grid, bet),
    handoff: { pool: POOL, contribution: 0, trigger: false },
    spunAt: new Date(),
    ...over,
  };
}

const migration = (name: string) => readFileSync(join(__dirname, '../../migrations', name), 'utf8');

describe.skipIf(!url)('PgSpinRepository (set TEST_DATABASE_URL to run)', () => {
  let pool: Pool;
  let repo: PgSpinRepository;

  const seedPlayer = (id: string, balance: number) =>
    pool.query('INSERT INTO players (id, balance) VALUES ($1, $2)', [id, balance]);
  const balanceOf = async (id: string) =>
    Number((await pool.query('SELECT balance FROM players WHERE id = $1', [id])).rows[0].balance);

  beforeAll(async () => {
    pool = new Pool({ connectionString: url });
    await pool.query(migration('001_spin_records.sql'));
    await pool.query(migration('002_spin_total_win.sql'));
    await pool.query(migration('003_players.sql'));
    await pool.query(migration('007_spin_settlement.sql'));
    await pool.query('INSERT INTO jackpot_pools (pool) VALUES ($1) ON CONFLICT DO NOTHING', [POOL]);
    repo = new PgSpinRepository(pool);
  });
  afterAll(async () => {
    await pool?.end();
  });

  it('debits the bet, credits the win and stores bet, result and payout (AC6, AC7)', async () => {
    const playerId = randomUUID();
    await seedPlayer(playerId, 20);
    const i = input(playerId, { grid: WINNING, bet: 10 });
    const { outcome, replayed } = await repo.settle(i);
    expect(replayed).toBe(false);
    expect(outcome.balance).toBe(20 - 10 + i.evaluation.totalWin);
    expect(await balanceOf(playerId)).toBe(outcome.balance);
    expect(await repo.findById(playerId, i.spinId)).toMatchObject({
      bet: 10,
      grid: WINNING,
      payout: i.evaluation.totalWin,
      evaluation: i.evaluation,
    });
  });

  it('writes an audit entry with the balance before and after (ADR-0021)', async () => {
    const playerId = randomUUID();
    await seedPlayer(playerId, 20);
    const i = input(playerId, { grid: WINNING, bet: 10 });
    const { outcome } = await repo.settle(i);
    const { rows } = await pool.query('SELECT * FROM audit_entries WHERE entity_id = $1', [playerId]);
    expect(rows).toHaveLength(1);
    expect(rows[0].before).toEqual({ balance: 20 });
    expect(rows[0].after).toMatchObject({ balance: outcome.balance, spinId: i.spinId });
  });

  it('creates the player with the starting balance on the first spin', async () => {
    const playerId = randomUUID();
    const { outcome } = await repo.settle(input(playerId));
    expect(outcome.balance).toBe(95 + outcome.evaluation.totalWin);
  });

  it('refuses a bet above the balance and writes nothing (AC9, AC10)', async () => {
    const playerId = randomUUID();
    await seedPlayer(playerId, 3);
    await expect(repo.settle(input(playerId))).rejects.toBeInstanceOf(InsufficientBalanceError);
    expect(await balanceOf(playerId)).toBe(3);
    expect(await repo.findRecent(playerId, 20)).toEqual([]);
  });

  it('lets a bet equal to the balance proceed (AC11)', async () => {
    const playerId = randomUUID();
    await seedPlayer(playerId, 5);
    const { outcome } = await repo.settle(input(playerId));
    expect(outcome.balance).toBe(outcome.evaluation.totalWin);
  });

  it('replays a repeated spin id without a second credit (AC13, AC14)', async () => {
    const playerId = randomUUID();
    await seedPlayer(playerId, 20);
    const i = input(playerId, { grid: WINNING, bet: 10 });
    const first = await repo.settle(i);
    const again = await repo.settle(i);
    expect(again.replayed).toBe(true);
    expect(again.outcome).toEqual(first.outcome);
    expect(await balanceOf(playerId)).toBe(first.outcome.balance);
    expect(await repo.findRecent(playerId, 20)).toHaveLength(1);
  });

  it('rolls the debit back when the record insert fails (AC6)', async () => {
    const playerId = randomUUID();
    await seedPlayer(playerId, 20);
    await expect(repo.settle(input(playerId, { spinId: 'not-a-uuid' }))).rejects.toThrow();
    expect(await balanceOf(playerId)).toBe(20);
  });

  it('does not overdraw under concurrent spins', async () => {
    const playerId = randomUUID();
    await seedPlayer(playerId, 5);
    const results = await Promise.allSettled([
      repo.settle(input(playerId)),
      repo.settle(input(playerId)),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(await balanceOf(playerId)).toBeGreaterThanOrEqual(0);
  });

  it('counts concurrent jackpot contributions exactly once', async () => {
    const before = await repo.poolAmount(POOL);
    const handoff = { pool: POOL, contribution: 0.05, trigger: false };
    await Promise.all([
      repo.settle(input(randomUUID(), { handoff })),
      repo.settle(input(randomUUID(), { handoff })),
    ]);
    expect(await repo.poolAmount(POOL)).toBeCloseTo(before + 0.1, 2);
  });

  it('still returns a row from before migration 007 with its win recomputed', async () => {
    const playerId = randomUUID();
    await pool.query(
      `INSERT INTO spin_records (id, player_id, bet, grid, jackpot_trigger)
       VALUES ($1, $2, 5, $3, false)`,
      [randomUUID(), playerId, JSON.stringify(WINNING)],
    );
    await pool.query(migration('007_spin_settlement.sql'));
    const [found] = await repo.findByPlayer(playerId);
    expect(found.totalWin).toBe(evaluateSpin(WINNING, 5).totalWin);
    const [recent] = await repo.findRecent(playerId, 20);
    expect(recent.payout).toBe(found.totalWin);
  });
});
