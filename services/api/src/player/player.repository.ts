export const PLAYER_REPOSITORY = Symbol('PLAYER_REPOSITORY');

export interface PlayerRepository {
  /** Returns the stored balance, or STARTING_BALANCE for a player with no stored row. Never writes. */
  getBalance(playerId: string): Promise<number>;
  /** Returns the operator the player belongs to, or null when there is none. Never writes. */
  getOperatorId(playerId: string): Promise<string | null>;
}
