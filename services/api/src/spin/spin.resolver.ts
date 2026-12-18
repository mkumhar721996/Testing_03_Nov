import type { JackpotHandoff, JackpotPolicy } from './jackpot.handoff';
import type { Grid } from './spin.constants';
import { evaluateSpin, type SpinResult } from './spin.evaluator';

export interface ResolvedSpin {
  grid: Grid;
  bet: number;
  /** Base wins. */
  evaluation: SpinResult;
  /** Jackpot decision. */
  handoff: JackpotHandoff;
  /** 0 until STORY-084 lands. */
  freeGameWin: number;
  /** 0 until STORY-085 lands. */
  jackpotWin: number;
  totalReturn: number;
}

/** What the resolver really implements today; STORY-084/085 flip these to true. */
export const RESOLVER_COMPONENTS: Readonly<{ base: boolean; freeGames: boolean; jackpot: boolean }> = {
  base: true,
  freeGames: false,
  jackpot: false,
};

/** The one path from grid to payout, shared by live play and the RTP simulation. */
export function resolveSpin(grid: Grid, bet: number, policy: JackpotPolicy): ResolvedSpin {
  const handoff = policy.decide(grid, bet);
  // Evaluated once so the stored win and the returned win cannot differ.
  const evaluation = evaluateSpin(grid, bet);
  const freeGameWin = 0;
  const jackpotWin = 0;
  return {
    grid,
    bet,
    evaluation,
    handoff,
    freeGameWin,
    jackpotWin,
    totalReturn: evaluation.totalWin + freeGameWin + jackpotWin,
  };
}
