import { ALLOWED_BETS } from './spin.constants';

export type BetCheck = { ok: true } | { ok: false; message: string };

/** `allowed` narrows the fixed steps to the operator's limits. */
export function validateBet(
  bet: unknown,
  balance: number,
  allowed: readonly number[] = ALLOWED_BETS,
): BetCheck {
  const inLimits = (allowed as readonly unknown[]).includes(bet);
  if (!inLimits || (bet as number) > balance) {
    return {
      ok: false,
      message: `Bet must be one of ${allowed.join(', ')} and not above your balance.`,
    };
  }
  return { ok: true };
}
