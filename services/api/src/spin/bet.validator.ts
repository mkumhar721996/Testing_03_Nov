import { ALLOWED_BETS, MAX_BET, MIN_BET } from './spin.constants';

export type BetCheck = { ok: true } | { ok: false; message: string };

const OPTION_ERROR = `Bet must be one of ${ALLOWED_BETS.join(', ')} and not above your balance.`;
const RANGE_ERROR = `Bet must be between ${MIN_BET}-${MAX_BET}. ${OPTION_ERROR}`;

export function validateBet(bet: unknown, balance: number): BetCheck {
  if (typeof bet !== 'number' || bet < MIN_BET || bet > MAX_BET) {
    return { ok: false, message: RANGE_ERROR };
  }
  const allowed = (ALLOWED_BETS as readonly number[]).includes(bet);
  if (!allowed || bet > balance) {
    return { ok: false, message: OPTION_ERROR };
  }
  return { ok: true };
}
