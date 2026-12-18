import type { JackpotHandoff } from './jackpot.handoff';
import type { Grid } from './spin.constants';
import type { SpinResult } from './spin.evaluator';
import type { SpinRecord } from './spin.record';

/** Thrown by `settle` when the player's balance is below the bet; nothing was written. */
export class InsufficientBalanceError extends Error {
  constructor() {
    super('Your balance is lower than the bet.');
  }
}

export interface SettleInput {
  spinId: string;
  playerId: string;
  bet: number;
  grid: Grid;
  evaluation: SpinResult;
  handoff: JackpotHandoff;
  spunAt: Date;
}

/** A settled spin as stored; `balance` is the player's balance right after it. */
export interface StoredSpin {
  spinId: string;
  bet: number;
  grid: Grid;
  evaluation: SpinResult;
  payout: number;
  balance: number;
  jackpotTrigger: boolean;
  spunAt: Date;
}

export interface SpinRepository {
  /**
   * In one transaction: locks the player, refuses a bet above the balance, debits the bet, credits
   * the win, stores the record, counts the jackpot handoff and writes the audit entry. A spin id
   * already stored for the player returns that spin unchanged (`replayed`), without a second credit.
   */
  settle(input: SettleInput): Promise<{ outcome: StoredSpin; replayed: boolean }>;
  findById(playerId: string, spinId: string): Promise<StoredSpin | null>;
  /** Newest first. */
  findRecent(playerId: string, limit: number): Promise<StoredSpin[]>;
  findByPlayer(playerId: string): Promise<SpinRecord[]>;
}
