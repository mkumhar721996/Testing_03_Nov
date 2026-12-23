import { BadRequestException, NotFoundException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import type { PlayerRepository } from '../player/player.repository';
import type { Grid } from './spin.constants';
import type { SpinRecord } from './spin.record';
import type { CollectResult, SpinRepository } from './spin.repository';
import { SpinController } from './spin.controller';
import { SpinService } from './spin.service';

const GUEST_ID = '6f1c1c0e-5a0e-4a63-9a3b-2f1d7a1e8c11';
const STUB: Grid = [0, 1, 2].map(() => ['S2', 'S3', 'S4', 'S5', 'S6']) as Grid;

const WIN: Grid = [0, 1, 2].map(() => Array(5).fill('S3')) as Grid;
const OTHER_GUEST = '0a1b2c3d-5a0e-4a63-9a3b-2f1d7a1e8c22';

function controller(balance = 100, grid: Grid = STUB) {
  const saved: SpinRecord[] = [];
  const collected = new Set<string>();
  const repo: SpinRepository = {
    saveWithJackpot: async (r) => {
      saved.push(r);
    },
    findByPlayer: async () => [],
    collectWin: async (playerId, spinId): Promise<CollectResult> => {
      const rec = saved.find((r) => r.id === spinId && r.playerId === playerId);
      if (!rec || rec.totalWin <= 0) return { status: 'not-found' };
      if (collected.has(spinId)) return { status: 'already-collected', balance };
      collected.add(spinId);
      balance += rec.totalWin;
      return { status: 'credited', credited: rec.totalWin, balance };
    },
  };
  const policy = { decide: () => ({ pool: 'p', contribution: 0, trigger: false }) };
  return new SpinController(new SpinService(repo, policy, () => grid, { getBalance: async () => balance } as PlayerRepository));
}

describe('SpinController', () => {
  it('collects a win once and answers 200 with credited 0 on a repeat (AC3)', async () => {
    const c = controller(100, WIN);
    const { spinId, evaluation } = await c.spin(GUEST_ID, { bet: 10 });
    const first = await c.collect(GUEST_ID, spinId);
    const again = await c.collect(GUEST_ID, spinId);
    expect(first).toMatchObject({ credited: evaluation.totalWin, alreadyCollected: false });
    expect(again).toEqual({ credited: 0, balance: first.balance, alreadyCollected: true });
  });

  it('answers the collect route with HTTP 200', () => {
    expect(Reflect.getMetadata('__httpCode__', SpinController.prototype.collect)).toBe(200);
  });

  it('answers 404 for another guest, an unknown id, a non-UUID id and a zero-win spin', async () => {
    const c = controller(100, WIN);
    const { spinId } = await c.spin(GUEST_ID, { bet: 10 });
    await expect(c.collect(OTHER_GUEST, spinId)).rejects.toBeInstanceOf(NotFoundException);
    await expect(c.collect(GUEST_ID, OTHER_GUEST)).rejects.toBeInstanceOf(NotFoundException);
    await expect(c.collect(GUEST_ID, 'not-a-uuid')).rejects.toBeInstanceOf(NotFoundException);
    const zero = controller();
    const lost = await zero.spin(GUEST_ID, { bet: 5 });
    await expect(zero.collect(GUEST_ID, lost.spinId)).rejects.toBeInstanceOf(NotFoundException);
  });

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
