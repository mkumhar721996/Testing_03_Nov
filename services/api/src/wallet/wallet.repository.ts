export const WALLET_REPOSITORY = Symbol('WALLET_REPOSITORY');

export interface OperatorRow {
  id: string;
  slug: string;
  name: string;
  active: boolean;
  startingBalance: number | null;
}

export interface SessionRow {
  id: string;
  operatorId: string;
  operatorActive: boolean;
  operatorStartingBalance: number | null;
  balance: number;
  lastSeenAt: Date;
}

/** Plain data access: time and business rules live in WalletService. */
export interface WalletRepository {
  findOperatorBySlug(slug: string): Promise<OperatorRow | null>;
  /** Joins the operator; the tenant comes from the stored row, never from the client. */
  findSession(id: string): Promise<SessionRow | null>;
  createSession(id: string, operatorId: string, balance: number, now: Date): Promise<void>;
  touch(id: string, now: Date): Promise<void>;
  /** Sets the balance only when it is 0; returns the new balance, or null when it was not 0. */
  resetIfZero(id: string, startingBalance: number, now: Date): Promise<number | null>;
}
