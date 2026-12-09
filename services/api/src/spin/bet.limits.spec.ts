import { describe, expect, it } from 'vitest';
import { allowedBetSteps } from './bet.limits';

describe('allowedBetSteps', () => {
  it('offers only the steps within the limits (AC1)', () => {
    expect(allowedBetSteps({ min: 2, max: 5 })).toEqual([2, 3, 5]);
  });

  it('offers every step when there is no limit (AC2)', () => {
    expect(allowedBetSteps({ min: null, max: null })).toEqual([1, 2, 3, 5, 10]);
  });

  it('applies a lone minimum or maximum', () => {
    expect(allowedBetSteps({ min: 5, max: null })).toEqual([5, 10]);
    expect(allowedBetSteps({ min: null, max: 3 })).toEqual([1, 2, 3]);
  });
});
