import type { Grid } from './spin.constants';
import { roundHalfUpCents } from './spin.evaluator';

export const SCATTERS_TO_TRIGGER = 3;
const MILLI_CENTS_PER_UNIT = 100000;

/** Scatters count anywhere in the grid, not only on paylines. */
export function countScatters(grid: Grid): number {
  return grid.flat().filter((s) => s === 'SCATTER').length;
}

export function triggersFreeGames(grid: Grid): boolean {
  return countScatters(grid) >= SCATTERS_TO_TRIGGER;
}

/** roundHalfUpCents takes thousandths of a cent, so the win is scaled before it is rounded. */
export function applyFreeMultiplier(win: number, multiplier: number): number {
  return roundHalfUpCents(Math.round(win * MILLI_CENTS_PER_UNIT * multiplier));
}
