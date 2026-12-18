import type { BetLimits } from './bet.limits';

export const BET_LIMITS_REPOSITORY = Symbol('BET_LIMITS_REPOSITORY');

/** Read only: the Operator Back Office story writes the limits. */
export interface BetLimitsRepository {
  /** Returns the operator's limits; a missing row or a null side means no restriction. */
  getLimits(): Promise<BetLimits>;
}
