import { describe, expect, it } from 'vitest';
import { validateBet } from './bet.validator';
import { ALLOWED_BETS, MAX_BET, MIN_BET } from './spin.constants';

describe('validateBet', () => {
  it('rejects a bet outside the allowed set (AC7-9)', () => {
    expect(validateBet(4, 100)).toEqual({ ok: false, message: expect.any(String) });
    expect(validateBet('5', 100).ok).toBe(false);
  });

  it('offers only 1, 2, 3, 5 and 10 (AC4)', () => {
    expect(ALLOWED_BETS).toEqual([1, 2, 3, 5, 10]);
    expect(validateBet(4, 100).ok).toBe(false);
  });

  it.each([0, 501])('refuses a bet of %s with a range message (AC11, AC12)', (bet) => {
    const check = validateBet(bet, 1000);
    expect(check).toEqual({ ok: false, message: expect.stringContaining(`${MIN_BET}-${MAX_BET}`) });
  });

  it('rejects a bet above the balance with the same result', () => {
    expect(validateBet(10, 5)).toEqual(validateBet(4, 100));
  });

  it('accepts an allowed bet the balance covers (AC10)', () => {
    expect(validateBet(5, 100)).toEqual({ ok: true });
    expect(validateBet(5, 5)).toEqual({ ok: true });
  });
});
