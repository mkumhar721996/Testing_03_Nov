import type { RandomInt } from './reel.generator';

/** Reproducible random source (mulberry32) for the RTP simulation only; live play keeps the CSPRNG. */
export function seededRandomInt(seed: number): RandomInt {
  let state = seed >>> 0;
  const next32 = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (t ^ (t >>> 14)) >>> 0;
  };
  return (maxExclusive) => {
    // Rejection sampling keeps the draw unbiased.
    const limit = 0x100000000 - (0x100000000 % maxExclusive);
    let n = next32();
    while (n >= limit) n = next32();
    return n % maxExclusive;
  };
}
