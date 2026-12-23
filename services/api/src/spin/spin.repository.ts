import type { JackpotHandoff } from './jackpot.handoff';
import type { SpinRecord } from './spin.record';

export type CollectResult =
  | { status: 'credited'; credited: number; balance: number }
  | { status: 'already-collected'; balance: number }
  | { status: 'not-found' };

export interface SpinRepository {
  /** Stores the record and counts the handoff in the shared pools, all or nothing. */
  saveWithJackpot(record: SpinRecord, handoff: JackpotHandoff): Promise<void>;
  findByPlayer(playerId: string): Promise<SpinRecord[]>;
  /** Marks the win collected and credits the player's balance in one step; a repeat credits nothing. */
  collectWin(playerId: string, spinId: string): Promise<CollectResult>;
}
