import type { JackpotHandoff } from './jackpot.handoff';
import type { SpinRecord } from './spin.record';

/** What a triggering spin hands over to start a free-games session. */
export interface NewFreeGames {
  bet: number;
  spinsTotal: number;
  multiplier: number;
}

export interface FreeGamesSession {
  id: string;
  playerId: string;
  bet: number;
  spinsTotal: number;
  spinsPlayed: number;
  multiplier: number;
  wonTotal: number;
  completedAt: Date | null;
}

/** The free spin the service decided: the record to store and the amount to credit. */
export interface FreeSpinPlay {
  record: SpinRecord;
  paid: number;
}

export interface FreeSpinSaved {
  session: FreeGamesSession;
  record: SpinRecord;
  /** Stored balance after the credit. */
  balance: number;
  /** True when this index was already played and nothing was written. */
  replay: boolean;
}

export class NoActiveFreeGamesError extends Error {
  constructor() {
    super('No free games are running.');
  }
}

export class FreeSpinOutOfOrderError extends Error {
  constructor(readonly expected: number) {
    super(`Out of order: free spin ${expected} is next.`);
  }
}

export interface SpinRepository {
  /** Stores the record and counts the handoff in the shared pools, all or nothing. A given `freeGames` starts its session in the same transaction. */
  saveWithJackpot(record: SpinRecord, handoff: JackpotHandoff, freeGames?: NewFreeGames): Promise<void>;
  findByPlayer(playerId: string): Promise<SpinRecord[]>;
  /** The player's running free-games session, or null. */
  getActiveFreeGames(playerId: string): Promise<FreeGamesSession | null>;
  /**
   * Plays free spin `expectedIndex` (1-based) in one transaction under a lock on the session: stores the spin,
   * advances the session and credits the balance. An index already played returns the stored spin untouched.
   */
  playFreeSpin(
    playerId: string,
    expectedIndex: number,
    play: (session: FreeGamesSession) => FreeSpinPlay,
  ): Promise<FreeSpinSaved>;
}
