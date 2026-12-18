import { describe, expect, it } from 'vitest';
import { seededRandomInt } from './seeded.random';

describe('seededRandomInt', () => {
  it('gives the same sequence for the same seed', () => {
    const a = seededRandomInt(42);
    const b = seededRandomInt(42);
    expect(Array.from({ length: 50 }, () => a(100))).toEqual(Array.from({ length: 50 }, () => b(100)));
  });

  it('differs for a different seed', () => {
    const a = seededRandomInt(1);
    const b = seededRandomInt(2);
    expect(Array.from({ length: 50 }, () => a(1000))).not.toEqual(Array.from({ length: 50 }, () => b(1000)));
  });

  it('stays within [0, max)', () => {
    const a = seededRandomInt(9);
    expect(Array.from({ length: 1000 }, () => a(7)).every((n) => Number.isInteger(n) && n >= 0 && n < 7)).toBe(true);
  });
});
