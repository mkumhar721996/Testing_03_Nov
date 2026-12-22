import type { Grid } from './spin.constants';

export interface SpinRecord {
  id: string;
  playerId: string;
  bet: number;
  grid: Grid;
  totalWin: number;
  /** The player's balance once this round settled; null for rows from before migration 006. */
  balanceAfter: number | null;
  jackpotTrigger: boolean;
  spunAt: Date;
}
