import { randomUUID } from 'node:crypto';
import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import type { JackpotPolicy } from './jackpot.handoff';
import { MemoryPlayers, MemorySpinRepository } from './memory-spin.fake';
import type { Grid } from './spin.constants';
import { SpinService } from './spin.service';

const GUEST_ID = '6f1c1c0e-5a0e-4a63-9a3b-2f1d7a1e8c11';
const FIXED: Grid = [0, 1, 2].map(() => ['S2', 'S3', 'S4', 'S5', 'S6']) as Grid;
// Three S3 on payline 2 (row 0, reels 0-2) pay 3 x stake per line; bet 10 -> stake 1 -> 3.
const WINNING: Grid = [
  ['S3', 'S3', 'S3', 'S5', 'S6'],
  ['S2', 'S4', 'S5', 'S7', 'S8'],
  ['S4', 'S5', 'S6', 'S8', 'S9'],
];
const SCATTERS: Grid = [
  ['SCATTER', 'S1', 'S2', 'S3', 'S4'],
  ['S5', 'SCATTER', 'S6', 'S7', 'S8'],
  ['S9', 'S10', 'SCATTER', 'S1', 'S2'],
];

function setup({
  trigger = false,
  balance = 100,
  grid = FIXED,
  limits = { min: null as number | null, max: null as number | null },
} = {}) {
  const players = new MemoryPlayers({ [GUEST_ID]: balance });
  const repo = new MemorySpinRepository(players);
  const policy: JackpotPolicy = {
    decide: () => ({ pool: 'test-pool', contribution: 0.05, trigger }),
  };
  const service = new SpinService(repo, policy, () => grid, players, {
    getLimits: async () => limits,
  });
  return { repo, players, service };
}

describe('SpinService', () => {
  it('never uses a client-sent grid (AC1, AC2)', async () => {
    const { service, repo } = setup();
    const clientGrid = [0, 1, 2].map(() => Array(5).fill('S1'));
    const out = await (service.spin as (...a: unknown[]) => Promise<{ grid: Grid }>).call(
      service,
      GUEST_ID,
      5,
      randomUUID(),
      { grid: clientGrid },
    );
    expect(out.grid).toEqual(FIXED);
    expect(repo.saved[0].grid).toEqual(out.grid);
  });

  it('stores bet, result and payout (AC7)', async () => {
    const { service, repo } = setup({ grid: WINNING });
    const out = await service.spin(GUEST_ID, 10, randomUUID());
    expect(repo.saved[0]).toMatchObject({
      bet: 10,
      grid: WINNING,
      evaluation: out.evaluation,
      payout: out.evaluation.totalWin,
    });
    expect(out.payout).toBeGreaterThan(0);
  });

  it('credits the win to the balance after debiting the bet (AC6)', async () => {
    const { service, players } = setup({ grid: WINNING, balance: 20 });
    const out = await service.spin(GUEST_ID, 10, randomUUID());
    expect(out.balance).toBe(20 - 10 + out.payout);
    expect(await players.getBalance(GUEST_ID)).toBe(out.balance);
  });

  it('adds a scatter payout to the balance (AC16)', async () => {
    const { service } = setup({ grid: SCATTERS, balance: 20 });
    const out = await service.spin(GUEST_ID, 10, randomUUID());
    expect(out.evaluation.scatterWin).toMatchObject({ count: 3 });
    expect(out.balance).toBe(20 - 10 + out.evaluation.totalWin);
  });

  it('hands the contribution to the pools once per spin', async () => {
    const { service, repo } = setup();
    await service.spin(GUEST_ID, 5, randomUUID());
    expect(repo.handoffs).toHaveLength(1);
  });

  it('stores jackpot trigger set and not set', async () => {
    const on = setup({ trigger: true });
    expect((await on.service.spin(GUEST_ID, 5, randomUUID())).jackpotTrigger).toBe(true);
    const off = setup({ trigger: false });
    await off.service.spin(GUEST_ID, 5, randomUUID());
    expect(off.repo.saved[0].jackpotTrigger).toBe(false);
  });

  it('rejects a bet that is not allowed', async () => {
    const { service, repo } = setup();
    await expect(service.spin(GUEST_ID, 7, randomUUID())).rejects.toBeInstanceOf(BadRequestException);
    expect(repo.saved).toHaveLength(0);
  });

  it('rejects a bet outside the operator limits (AC1)', async () => {
    const { service, repo } = setup({ limits: { min: 2, max: 5 } });
    await expect(service.spin(GUEST_ID, 10, randomUUID())).rejects.toBeInstanceOf(BadRequestException);
    expect(repo.saved).toHaveLength(0);
  });

  it('refuses a bet above the balance, saves nothing and leaves the balance (AC9, AC10)', async () => {
    const { service, repo, players } = setup({ balance: 3 });
    await expect(service.spin(GUEST_ID, 5, randomUUID())).rejects.toBeInstanceOf(BadRequestException);
    expect(repo.saved).toHaveLength(0);
    expect(await players.getBalance(GUEST_ID)).toBe(3);
  });

  it('accepts a bet equal to the balance (AC11)', async () => {
    const { service, repo } = setup({ balance: 5 });
    const out = await service.spin(GUEST_ID, 5, randomUUID());
    expect(out.balance).toBeGreaterThanOrEqual(0);
    expect(repo.saved).toHaveLength(1);
  });

  it('turns a refusal inside settlement into a 400 (AC9)', async () => {
    const { service, repo } = setup({ balance: 5 });
    repo.settle = async () => {
      const { InsufficientBalanceError } = await import('./spin.repository');
      throw new InsufficientBalanceError();
    };
    await expect(service.spin(GUEST_ID, 5, randomUUID())).rejects.toBeInstanceOf(BadRequestException);
  });

  it('returns the stored spin for a repeated spin id and credits the win once (AC13, AC14)', async () => {
    const { service, repo, players } = setup({ grid: WINNING, balance: 20 });
    const id = randomUUID();
    const first = await service.spin(GUEST_ID, 10, id);
    const again = await service.spin(GUEST_ID, 10, id);
    expect(again).toEqual(first);
    expect(repo.saved).toHaveLength(1);
    expect(await players.getBalance(GUEST_ID)).toBe(first.balance);
  });

  it('reports the offered steps and balance (AC1, AC2)', async () => {
    expect(await setup({ limits: { min: 2, max: 5 } }).service.config(GUEST_ID)).toEqual({
      steps: [2, 3, 5],
      balance: 100,
    });
    expect((await setup().service.config(GUEST_ID)).steps).toEqual([1, 2, 3, 5, 10]);
  });

  it('lists the newest spins first with bet, result and payout (AC7)', async () => {
    const { service } = setup({ grid: WINNING });
    await service.spin(GUEST_ID, 5, randomUUID());
    const last = await service.spin(GUEST_ID, 10, randomUUID());
    const [row] = await service.history(GUEST_ID);
    expect(row).toMatchObject({ id: last.spinId, bet: 10, payout: last.payout });
    expect(row.result).toContain('Payline');
  });

  it('finds a stored spin and 404s for another player', async () => {
    const { service } = setup();
    const out = await service.spin(GUEST_ID, 5, randomUUID());
    expect(await service.find(GUEST_ID, out.spinId)).toEqual(out);
    await expect(service.find(randomUUID(), out.spinId)).rejects.toThrow('Spin not found');
  });
});
