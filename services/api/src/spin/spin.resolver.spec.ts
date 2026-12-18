import { describe, expect, it } from 'vitest';
import type { PlayerRepository } from '../player/player.repository';
import { PLACEHOLDER_JACKPOT_POLICY } from './jackpot.handoff';
import { generateGrid } from './reel.generator';
import type { Grid } from './spin.constants';
import { RESOLVER_COMPONENTS, resolveSpin } from './spin.resolver';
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

  it('totals a known grid to the literal expected return', () => {
    // Every one of the 10 paylines is five S1 (100x the 1.00 per-line stake at bet 10).
    const grid = Array.from({ length: 3 }, () => Array(5).fill('S1')) as Grid;
    const r = resolveSpin(grid, 10, PLACEHOLDER_JACKPOT_POLICY);
    expect(r.totalReturn).toBe(1000);
  });

  it('simulateRtp totals match summing resolveSpin over the same seeded grids', () => {
    const randomInt = seededRandomInt(5);
    let cents = 0;
    for (let i = 0; i < 500; i++) {
      cents += Math.round(resolveSpin(generateGrid(randomInt), 10, PLACEHOLDER_JACKPOT_POLICY).totalReturn * 100);
    }
    expect(simulateRtp({ spins: 500, seed: 5, bet: 10 }).totalReturned).toBe(cents / 100);
  });

  it('only claims a component when it can produce a win', () => {
    const randomInt = seededRandomInt(11);
    let freeWins = 0;
    let jackpotWins = 0;
    for (let i = 0; i < 20_000; i++) {
      const r = resolveSpin(generateGrid(randomInt), 10, PLACEHOLDER_JACKPOT_POLICY);
      freeWins += r.freeGameWin;
      jackpotWins += r.jackpotWin;
    }
    if (RESOLVER_COMPONENTS.freeGames) expect(freeWins).toBeGreaterThan(0);
    else expect(freeWins).toBe(0);
    if (RESOLVER_COMPONENTS.jackpot) expect(jackpotWins).toBeGreaterThan(0);
    else expect(jackpotWins).toBe(0);
  });
});
