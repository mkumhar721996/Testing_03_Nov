import type { Grid } from './spin.constants';

export interface SpinRecord {
  id: string;
  playerId: string;
  bet: number;
  grid: Grid;
  totalWin: number;
  jackpotTrigger: boolean;
  spunAt: Date;
  /** Set only on free spins. */
  freeSessionId?: string | null;
  freeSpinIndex?: number | null;
  /** Amount credited after the free-games multiplier. */
  paidWin?: number | null;
}
