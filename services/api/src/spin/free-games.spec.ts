import { describe, expect, it } from 'vitest';
import { applyFreeMultiplier, countScatters, triggersFreeGames } from './free-games';
import { gridWithScatters } from './test-grids';

describe('free games rules', () => {
  it('starts free games from 3 or more scatters (AC1)', () => {
    expect(triggersFreeGames(gridWithScatters(3))).toBe(true);
    expect(triggersFreeGames(gridWithScatters(5))).toBe(true);
  });

  it('does not start free games from 2 scatters (AC2)', () => {
    expect(countScatters(gridWithScatters(2))).toBe(2);
    expect(triggersFreeGames(gridWithScatters(2))).toBe(false);
    expect(triggersFreeGames(gridWithScatters(0))).toBe(false);
  });

  it('multiplies a win and rounds half-up to cents (AC7)', () => {
    expect(applyFreeMultiplier(5, 2)).toBe(10);
    expect(applyFreeMultiplier(0.05, 2.5)).toBe(0.13);
    expect(applyFreeMultiplier(0, 2)).toBe(0);
  });
});
