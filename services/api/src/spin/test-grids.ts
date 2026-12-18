import type { Grid } from './spin.constants';

/** A grid with no winning line and exactly `n` scatters (one per reel, from the first). */
export function gridWithScatters(n: number): Grid {
  const grid = [0, 1, 2].map(() => ['S2', 'S3', 'S4', 'S5', 'S6']) as Grid;
  for (let i = 0; i < n; i++) grid[i % 3][i] = 'SCATTER';
  return grid;
}
