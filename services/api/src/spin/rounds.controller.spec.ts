import { randomUUID } from 'node:crypto';
import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { RECENT_ROUNDS_LIMIT, RoundsController } from './rounds.controller';
import type { Grid } from './spin.constants';
import type { SpinRecord } from './spin.record';
import type { SpinRepository } from './spin.repository';

const GRID = [0, 1, 2].map(() => Array(5).fill('S1')) as Grid;

function rec(playerId: string, i: number, over: Partial<SpinRecord> = {}): SpinRecord {
  return {
    id: randomUUID(),
    playerId,
    bet: 5,
    grid: GRID,
    totalWin: 0,
    balanceAfter: 100 - i,
    jackpotTrigger: false,
    spunAt: new Date(Date.UTC(2026, 0, 1, 0, 0, i)),
    ...over,
  };
}

function repoWith(records: SpinRecord[]): SpinRepository {
  const byNewest = (id: string) =>
    records.filter((r) => r.playerId === id).sort((a, b) => b.spunAt.getTime() - a.spunAt.getTime());
  return {
    saveWithJackpot: async () => undefined,
    findByPlayer: async (id) => byNewest(id).reverse(),
    findRecentByPlayer: async (id, limit) => byNewest(id).slice(0, limit),
  };
}

describe('RoundsController', () => {
  it('lists a recorded round with bet, result, win and balance after (AC1, AC2, AC3)', async () => {
    const id = randomUUID();
    const controller = new RoundsController(
      repoWith([rec(id, 0, { totalWin: 12.5, balanceAfter: 107.5 }), rec(id, 1, { balanceAfter: 102.5 })]),
    );
    const { rounds } = await controller.recent(id);
    expect(rounds).toHaveLength(2);
    expect(rounds[0]).toMatchObject({ bet: 5, result: 'loss', win: 0, balanceAfter: 102.5 });
    expect(rounds[1]).toMatchObject({ bet: 5, result: 'win', win: 12.5, balanceAfter: 107.5 });
  });

  it('shows exactly the 20 newest of 21 rounds, newest first (AC4, AC7)', async () => {
    const id = randomUUID();
    const records = Array.from({ length: 21 }, (_, i) => rec(id, i));
    const { rounds } = await new RoundsController(repoWith(records)).recent(id);
    expect(rounds).toHaveLength(RECENT_ROUNDS_LIMIT);
    expect(rounds[0].playedAt).toBe(records[20].spunAt.toISOString());
    expect(rounds[19].playedAt).toBe(records[1].spunAt.toISOString());
  });

  it('shows all 20 when there are exactly 20 (AC5)', async () => {
    const id = randomUUID();
    const records = Array.from({ length: 20 }, (_, i) => rec(id, i));
    const { rounds } = await new RoundsController(repoWith(records)).recent(id);
    expect(rounds).toHaveLength(20);
  });

  it('returns no rows for a player with no rounds, and none of another player (AC8, AC9)', async () => {
    const controller = new RoundsController(repoWith([rec(randomUUID(), 0)]));
    expect(await controller.recent(randomUUID())).toEqual({ rounds: [] });
  });

  it('passes a null balance after through for legacy rounds', async () => {
    const id = randomUUID();
    const { rounds } = await new RoundsController(repoWith([rec(id, 0, { balanceAfter: null })])).recent(id);
    expect(rounds[0].balanceAfter).toBeNull();
  });

  it.each([undefined, 'not-a-uuid'])('rejects guest id %s with 400', async (id) => {
    const err = await new RoundsController(repoWith([])).recent(id).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(BadRequestException);
  });
});
