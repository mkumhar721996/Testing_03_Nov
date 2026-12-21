export const ACTIVITY_REPORT_REPOSITORY = Symbol('ACTIVITY_REPORT_REPOSITORY');

/** `winsAmount` is the sum of every spin's total win; `winningSpins` counts spins that won anything. */
export interface ActivityFigures {
  spins: number;
  winsAmount: number;
  winningSpins: number;
  activePlayers: number;
  jackpotHits: number;
}

export interface ActivityReportRepository {
  /** Counts only players of `operatorId`; both days are `YYYY-MM-DD` (UTC) and included. */
  activity(operatorId: string, fromDay: string, toDay: string): Promise<ActivityFigures>;
}
