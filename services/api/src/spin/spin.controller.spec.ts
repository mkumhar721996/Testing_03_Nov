import { randomUUID } from 'node:crypto';
import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { MemoryPlayers, MemorySpinRepository } from './memory-spin.fake';
import type { Grid } from './spin.constants';
import { SpinController } from './spin.controller';
import { SpinService } from './spin.service';

const GUEST_ID = '6f1c1c0e-5a0e-4a63-9a3b-2f1d7a1e8c11';
const STUB: Grid = [0, 1, 2].map(() => ['S2', 'S3', 'S4', 'S5', 'S6']) as Grid;

function controller(balance = 100, limits = { min: null as number | null, max: null as number | null }) {
  const players = new MemoryPlayers({ [GUEST_ID]: balance });
  const policy = { decide: () => ({ pool: 'p', contribution: 0, trigger: false }) };
  return new SpinController(
    new SpinService(new MemorySpinRepository(players), policy, () => STUB, players, {
      getLimits: async () => limits,
    }),
  );
}

const status = (e: unknown) => (e as BadRequestException).getStatus();

describe('SpinController', () => {
  it('returns the server-generated grid, ignoring a client grid', async () => {
    const clientGrid = [0, 1, 2].map(() => Array(5).fill('S1'));
    const body = { bet: 5, spinId: randomUUID(), grid: clientGrid } as { bet: number; spinId: string };
    const res = await controller().spin(GUEST_ID, body);
    expect(res.grid).toEqual(STUB);
  });

  it('returns the payout and the settled balance (AC5, AC6)', async () => {
    const res = await controller(20).spin(GUEST_ID, { bet: 5, spinId: randomUUID() });
    expect(res.payout).toBe(res.evaluation.totalWin);
    expect(res.balance).toBe(15 + res.payout);
  });

  it.each([undefined, 'not-a-uuid'])('rejects guest id %s with 400', async (id) => {
    const err = await controller()
      .spin(id, { bet: 5, spinId: randomUUID() })
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(BadRequestException);
    expect(status(err)).toBe(400);
  });

  it.each([undefined, 'nope'])('rejects spin id %s with 400', async (spinId) => {
    const err = await controller()
      .spin(GUEST_ID, { bet: 5, spinId: spinId as string })
      .catch((e: unknown) => e);
    expect(status(err)).toBe(400);
  });

  it('rejects a disallowed bet with 400', async () => {
    const err = await controller()
      .spin(GUEST_ID, { bet: 7, spinId: randomUUID() })
      .catch((e: unknown) => e);
    expect(status(err)).toBe(400);
  });

  it('rejects a bet above the balance with 400 naming the balance (AC9)', async () => {
    const err = await controller(7)
      .spin(GUEST_ID, { bet: 10, spinId: randomUUID() })
      .catch((e: unknown) => e);
    expect(status(err)).toBe(400);
    expect((err as BadRequestException).message).toMatch(/balance/i);
  });

  it('serves the offered steps and balance from the operator limits (AC1)', async () => {
    expect(await controller(100, { min: 2, max: 5 }).config(GUEST_ID)).toEqual({
      steps: [2, 3, 5],
      balance: 100,
    });
  });

  it('serves all five steps when nothing limits them (AC2)', async () => {
    expect((await controller().config(GUEST_ID)).steps).toEqual([1, 2, 3, 5, 10]);
  });

  it('serves history and a stored spin by id for the guest only (AC7, AC13)', async () => {
    const c = controller();
    const spinId = randomUUID();
    const out = await c.spin(GUEST_ID, { bet: 5, spinId });
    expect(await c.history(GUEST_ID)).toHaveLength(1);
    expect(await c.find(GUEST_ID, spinId)).toEqual(out);
    const err = await c.find(undefined, spinId).catch((e: unknown) => e);
    expect(status(err)).toBe(400);
  });
});
