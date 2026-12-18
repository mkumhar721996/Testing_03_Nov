import { BadRequestException, ConflictException } from '@nestjs/common';
import { afterEach, describe, expect, it } from 'vitest';
import type { JackpotPolicy } from './jackpot.handoff';
import { MemorySpinRepository } from './memory-spin.repository';
import { gridWithScatters } from './test-grids';
import type { PlayerRepository } from '../player/player.repository';
import { FREE_GAMES, type Grid } from './spin.constants';
import { SpinService } from './spin.service';

const GUEST_ID = '6f1c1c0e-5a0e-4a63-9a3b-2f1d7a1e8c11';
const FIXED: Grid = [0, 1, 2].map(() => ['S2', 'S3', 'S4', 'S5', 'S6']) as Grid;

function setup({ trigger = false, balance = 100, grid = FIXED }: { trigger?: boolean; balance?: number; grid?: Grid } = {}) {
  const repo = new MemorySpinRepository();
  const policy: JackpotPolicy = {
    decide: () => ({ pool: 'test-pool', contribution: 0.05, trigger }),
  };
  const service = new SpinService(repo, policy, () => grid, { getBalance: async () => balance } as PlayerRepository);
  return { repo, policy, service };
}

describe('SpinService', () => {
  it('never uses a client-sent grid (AC1, AC2)', async () => {
    const { service, repo } = setup();
    const clientGrid = [0, 1, 2].map(() => Array(5).fill('S1'));
    const out = await (service.spin as (...a: unknown[]) => Promise<{ grid: Grid }>)(
      GUEST_ID,
      5,
      { grid: clientGrid },
    );
    expect(out.grid).not.toEqual(clientGrid);
    expect(out.grid).toEqual(FIXED);
    expect(repo.saved[0].grid).toEqual(out.grid);
  });

  it('stores grid, bet, player id and time (AC3)', async () => {
    const { service, repo } = setup();
    const out = await service.spin('guest-1', 5);
    const [rec] = await repo.findByPlayer('guest-1');
    expect(rec).toMatchObject({ playerId: 'guest-1', bet: 5, grid: out.grid });
    expect(rec.spunAt).toBeInstanceOf(Date);
  });

  it('stores bet, grid and total win (AC11)', async () => {
    const { service, repo } = setup();
    const out = await service.spin('guest-1', 5);
    expect(repo.saved[0]).toMatchObject({
      bet: 5,
      grid: out.grid,
      totalWin: out.evaluation.totalWin,
    });
  });

  it('stores a positive total win for a winning grid (AC11)', async () => {
    const repo = new MemorySpinRepository();
    const policy: JackpotPolicy = {
      decide: () => ({ pool: 'test-pool', contribution: 0, trigger: false }),
    };
    const winning: Grid = [0, 1, 2].map(() => Array(5).fill('S3')) as Grid;
    const service = new SpinService(repo, policy, () => winning, { getBalance: async () => 100 } as PlayerRepository);
    const out = await service.spin('guest-1', 10);
    expect(repo.saved[0].totalWin).toBeGreaterThan(0);
    expect(repo.saved[0].totalWin).toBe(out.evaluation.totalWin);
  });

  it('hands the contribution to the pools once per spin (AC4)', async () => {
    const { service, repo } = setup();
    await Promise.all([service.spin('a', 5), service.spin('b', 5)]);
    expect(repo.handoffs).toHaveLength(2);
  });

  it('stores jackpot trigger set (AC5)', async () => {
    const { service, repo } = setup({ trigger: true });
    const out = await service.spin('guest-1', 5);
    expect(repo.saved[0].jackpotTrigger).toBe(true);
    expect(out.jackpotTrigger).toBe(true);
  });

  it('stores jackpot trigger not set (AC6)', async () => {
    const { service, repo } = setup({ trigger: false });
    await service.spin('guest-1', 5);
    expect(repo.saved[0].jackpotTrigger).toBe(false);
  });

  it('rejects a bet that is not allowed', async () => {
    const { service, repo } = setup();
    await expect(service.spin('guest-1', 7)).rejects.toThrow();
    expect(repo.saved).toHaveLength(0);
  });

  it('rejects a bet of 4 with a balance of 100 (AC9)', async () => {
    const { service } = setup({ balance: 100 });
    await expect(service.spin('guest-1', 4)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects a bet of 10 with a balance of 7 (AC10)', async () => {
    const { service, repo } = setup({ balance: 7 });
    await expect(service.spin('guest-1', 10)).rejects.toBeInstanceOf(BadRequestException);
    expect(repo.saved).toHaveLength(0);
  });

  it('accepts a bet of 10 with a balance of 10 (AC11)', async () => {
    const { service, repo } = setup({ balance: 10 });
    await expect(service.spin('guest-1', 10)).resolves.toMatchObject({ bet: 10 });
    expect(repo.saved).toHaveLength(1);
  });
});

describe('SpinService free games', () => {
  const original = { ...FREE_GAMES };
  afterEach(() => Object.assign(FREE_GAMES, original));

  const WINNING: Grid = [0, 1, 2].map(() => Array(5).fill('S3')) as Grid;

  async function running(grid: Grid, played = 0) {
    const ctx = setup({ grid });
    await ctx.repo.saveWithJackpot(
      { id: 'seed', playerId: 'guest-1', bet: 5, grid: FIXED, totalWin: 0, jackpotTrigger: false, spunAt: new Date() },
      { pool: 'p', contribution: 0, trigger: false },
      { bet: 5, spinsTotal: FREE_GAMES.spins, multiplier: FREE_GAMES.multiplier },
    );
    ctx.repo.sessions[0].spinsPlayed = played;
    return ctx;
  }

  it('starts free games on 3 scatters (AC1)', async () => {
    const { service, repo } = setup({ grid: gridWithScatters(3) });
    const out = await service.spin('guest-1', 5);
    expect(out.freeGames).toEqual({ spins: 10, multiplier: 2 });
    expect(repo.sessions).toHaveLength(1);
    expect(repo.sessions[0]).toMatchObject({ bet: 5, spinsTotal: 10, spinsPlayed: 0 });
  });

  it('starts no free games on 2 scatters (AC2)', async () => {
    const { service, repo } = setup({ grid: gridWithScatters(2) });
    expect((await service.spin('guest-1', 5)).freeGames).toBeNull();
    expect(repo.sessions).toHaveLength(0);
  });

  it('charges no bet on a free spin (AC3)', async () => {
    const { service } = await running(FIXED);
    const out = await service.playFreeSpin('guest-1', 1);
    expect(out.balance).toBe(100);
    expect(out.paid).toBe(0);
  });

  it('credits the multiplied win (AC4, AC7)', async () => {
    const { service } = await running(WINNING);
    const out = await service.playFreeSpin('guest-1', 1);
    expect(out.evaluation.totalWin).toBeGreaterThan(0);
    expect(out.paid).toBe(out.evaluation.totalWin * 2);
    expect(out.balance).toBe(100 + out.paid);
  });

  it('never starts a new session on scatters in free games (AC5)', async () => {
    const { service, repo } = await running(gridWithScatters(3), 5);
    const out = await service.playFreeSpin('guest-1', 6);
    expect(out.scatterCount).toBe(3);
    expect(out.freeSpin).toEqual({ index: 6, total: 10, remaining: 4 });
    expect(repo.sessions).toHaveLength(1);
    expect(repo.sessions[0].spinsTotal).toBe(10);
  });

  it('rejects a base spin while free games run', async () => {
    const { service, repo } = await running(FIXED);
    await expect(service.spin('guest-1', 5)).rejects.toBeInstanceOf(ConflictException);
    expect(repo.saved).toHaveLength(1);
  });

  it('plays the designer-set number of free spins (AC6)', async () => {
    FREE_GAMES.spins = 7;
    const { service, repo } = setup({ grid: gridWithScatters(3) });
    await service.spin('guest-1', 5);
    expect(repo.sessions[0].spinsTotal).toBe(7);
    for (let i = 1; i <= 6; i++) expect((await service.playFreeSpin('guest-1', i)).completed).toBe(false);
    const last = await service.playFreeSpin('guest-1', 7);
    expect(last.completed).toBe(true);
    expect(last.freeSpin.remaining).toBe(0);
    expect(repo.sessions[0].completedAt).toBeInstanceOf(Date);
    await expect(service.playFreeSpin('guest-1', 8)).rejects.toBeInstanceOf(ConflictException);
  });

  it('uses the multiplier the session started with (AC7)', async () => {
    FREE_GAMES.multiplier = 3;
    const { service } = await running(WINNING);
    FREE_GAMES.multiplier = 5;
    const out = await service.playFreeSpin('guest-1', 1);
    expect(out.multiplier).toBe(3);
    expect(out.paid).toBe(out.evaluation.totalWin * 3);
  });

  it('rejects an out-of-order index and writes nothing (AC9)', async () => {
    const { service, repo } = await running(WINNING, 3);
    await expect(service.playFreeSpin('guest-1', 6)).rejects.toBeInstanceOf(ConflictException);
    expect(repo.saved).toHaveLength(1);
  });

  it('returns the stored spin again for an index already played (AC8, AC9)', async () => {
    const { service, repo } = await running(WINNING);
    const first = await service.playFreeSpin('guest-1', 1);
    const again = await service.playFreeSpin('guest-1', 1);
    expect(again.replay).toBe(true);
    expect(again.paid).toBe(first.paid);
    expect(again.balance).toBe(first.balance);
    expect(repo.saved).toHaveLength(2);
  });

  it('reports the session and stored balance for a resume (AC9, AC10)', async () => {
    const { service } = await running(WINNING, 3);
    await expect(service.getFreeGames('guest-1')).resolves.toEqual({
      active: true,
      spinsTotal: 10,
      spinsPlayed: 3,
      multiplier: 2,
      wonTotal: 0,
      balance: 100,
    });
  });

  it('reports no session when none is running', async () => {
    const { service } = setup();
    await expect(service.getFreeGames('guest-1')).resolves.toMatchObject({ active: false, spinsPlayed: 0 });
  });
});
