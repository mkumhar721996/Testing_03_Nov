import { ALLOWED_BETS } from './spin.constants';

export interface BetLimits {
  min: number | null;
  max: number | null;
}

/** The fixed bet steps that fit the operator's limits; a null limit does not restrict. */
export function allowedBetSteps(limits: BetLimits): number[] {
  return ALLOWED_BETS.filter(
    (step) => (limits.min === null || step >= limits.min) && (limits.max === null || step <= limits.max),
  );
}
