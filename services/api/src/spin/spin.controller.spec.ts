import { BadRequestException, ConflictException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import type { PlayerRepository } from '../player/player.repository';
import { MemorySpinRepository } from './memory-spin.repository';
import type { Grid } from './spin.constants';
import { SpinController } from './spin.controller';
import { SpinService } from './spin.service';

const GUEST_ID = '6f1c1c0e-5a0e-4a63-9a3b-2f1d7a1e8c11';
const STUB: Grid = [0, 1, 2].map(() => ['S2', 'S3', 'S4', 'S5', 'S6']) as Grid;

function setup(balance = 100, grid: Grid = STUB) {
  const repo = new MemorySpinRepository();
  const policy = { decide: () => ({ pool: 'p', contribution: 0, trigger: false }) };
  const players = { getBalance: async (id: string) => repo.balances.get(id) ?? balance } as PlayerRepository;
  return { repo, controller: new SpinController(new SpinService(repo, policy, () => grid, players)) };
}

function controller(balance = 100) {
  return setup(balance).controller;
}

/** A running free-games session of 10 spins at a bet of 5, `played` of them done. */
async function withSession(played = 0, grid: Grid = STUB) {
  const ctx = setup(100, grid);
  await ctx.repo.saveWithJackpot(
    { id: 'seed', playerId: GUEST_ID, bet: 5, grid: STUB, totalWin: 0, jackpotTrigger: false, spunAt: new Date() },
    { pool: 'p', contribution: 0, trigger: false },
    { bet: 5, spinsTotal: 10, multiplier: 2 },
  );
  ctx.repo.sessions[0].spinsPlayed = played;
  return ctx;
}

describe('SpinController', () => {
  it('returns the server-generated grid, ignoring a client grid', async () => {
    const clientGrid = [0, 1, 2].map(() => Array(5).fill('S1'));
    const body = { bet: 5, grid: clientGrid } as { bet: number };
    const res = await controller().spin(GUEST_ID, body);
    expect(res.grid).toEqual(STUB);
  });

  it.each([undefined, 'not-a-uuid'])('rejects guest id %s with 400', async (id) => {
    const err = await controller()
      .spin(id, { bet: 5 })
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(BadRequestException);
    expect((err as BadRequestException).getStatus()).toBe(400);
  });

  it('rejects a disallowed bet with 400', async () => {
    const err = await controller()
      .spin(GUEST_ID, { bet: 7 })
      .catch((e: unknown) => e);
    expect((err as BadRequestException).getStatus()).toBe(400);
  });

  it('rejects a bet above the balance with 400 (AC10)', async () => {
    const err = await controller(7)
      .spin(GUEST_ID, { bet: 10 })
      .catch((e: unknown) => e);
    expect((err as BadRequestException).getStatus()).toBe(400);
  });
});

describe('SpinController free games', () => {
  it('plays the next free spin with the stored bet (AC6)', async () => {
    const { controller } = await withSession();
    const res = await controller.playFree(GUEST_ID, { index: 1 });
    expect(res.freeSpin).toEqual({ index: 1, total: 10, remaining: 9 });
    expect(res.replay).toBe(false);
  });

  it('answers 409 when no free games run (AC6)', async () => {
    const err = await controller()
      .playFree(GUEST_ID, { index: 1 })
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ConflictException);
    expect((err as ConflictException).getStatus()).toBe(409);
  });

  it('answers 409 for an out-of-order index and writes nothing (AC9)', async () => {
    const { controller, repo } = await withSession(3);
    const err = await controller.playFree(GUEST_ID, { index: 6 }).catch((e: unknown) => e);
    expect((err as ConflictException).getStatus()).toBe(409);
    expect(repo.saved).toHaveLength(1);
  });

  it('answers 400 for a bad guest id', async () => {
    const err = await controller()
      .playFree('not-a-uuid', { index: 1 })
      .catch((e: unknown) => e);
    expect((err as BadRequestException).getStatus()).toBe(400);
  });

  it('stores the spin and the credit even when the caller never reads the response (AC8)', async () => {
    const win: Grid = [0, 1, 2].map(() => Array(5).fill('S3')) as Grid;
    const { controller, repo } = await withSession(0, win);
    void controller.playFree(GUEST_ID, { index: 1 });
    await new Promise((resolve) => setImmediate(resolve));
    expect(await repo.findByPlayer(GUEST_ID)).toHaveLength(2);
    expect(repo.balances.get(GUEST_ID)).toBeGreaterThan(100);
  });

  it('reports where free games stand after three spins (AC9)', async () => {
    const { controller } = await withSession();
    for (const index of [1, 2, 3]) await controller.playFree(GUEST_ID, { index });
    await expect(controller.freeGames(GUEST_ID)).resolves.toMatchObject({ active: true, spinsPlayed: 3, spinsTotal: 10 });
  });
});
