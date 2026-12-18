import { describe, expect, it, vi } from 'vitest';
import type { PlayerRepository } from '../player/player.repository';
import { PLACEHOLDER_JACKPOT_POLICY } from './jackpot.handoff';
import { generateGrid } from './reel.generator';
import * as resolverModule from './spin.resolver';
import { resolveSpin } from './spin.resolver';
import { simulateRtp } from './rtp.simulator';
import { seededRandomInt } from './seeded.random';
import { SpinService } from './spin.service';

describe('resolveSpin', () => {
  it('SpinService returns exactly what resolveSpin computes for the generated grid', async () => {
    const grid = generateGrid(seededRandomInt(7));
    const expected = resolveSpin(grid, 10, PLACEHOLDER_JACKPOT_POLICY);
    const repo = { saveWithJackpot: async () => undefined, findByPlayer: async () => [] };
    const svc = new SpinService(repo, PLACEHOLDER_JACKPOT_POLICY, () => grid, {
      getBalance: async () => 100,
    } as PlayerRepository);
    const out = await svc.spin('p1', 10);
    expect(out.evaluation).toEqual(expected.evaluation);
    expect(out.jackpotTrigger).toBe(expected.handoff.trigger);
  });

  it('totals base, free-game and jackpot wins', () => {
    const grid = generateGrid(seededRandomInt(3));
    const r = resolveSpin(grid, 10, PLACEHOLDER_JACKPOT_POLICY);
    expect(r.totalReturn).toBeCloseTo(r.evaluation.totalWin + r.freeGameWin + r.jackpotWin, 10);
  });

  it('simulateRtp calls resolveSpin for every spin', () => {
    const spy = vi.spyOn(resolverModule, 'resolveSpin');
    simulateRtp({ spins: 1000, seed: 1 });
    expect(spy).toHaveBeenCalledTimes(1000);
    spy.mockRestore();
  });
});
