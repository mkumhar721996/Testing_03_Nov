import type { JackpotHandoff } from './jackpot.handoff';
import type { SpinRecord } from './spin.record';

/** The stake is above the stored balance, so the round was not played. */
export class InsufficientBalanceError extends Error {
  constructor() {
    super('Bet is above the balance.');
  }
}

export interface SpinRepository {
  /**
   * Stores the record, counts the handoff in the shared pools and settles the stake and win
   * on the player's balance, all or nothing. Throws InsufficientBalanceError when the stake is
   * above the stored balance.
   */
  saveWithJackpot(record: SpinRecord, handoff: JackpotHandoff): Promise<void>;
  findByPlayer(playerId: string): Promise<SpinRecord[]>;
}
