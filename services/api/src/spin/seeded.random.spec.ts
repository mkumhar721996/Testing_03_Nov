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

  it('draws each value of a small range about equally often', () => {
    const a = seededRandomInt(123);
    const max = 6;
    const n = 60_000;
    const counts = Array(max).fill(0);
    for (let i = 0; i < n; i++) counts[a(max)]++;
    const expected = n / max;
    const chi2 = counts.reduce((sum, c) => sum + (c - expected) ** 2 / expected, 0);
    // 5 degrees of freedom: 20.5 is the 0.1% critical value.
    expect(chi2).toBeLessThan(20.5);
  });
});
