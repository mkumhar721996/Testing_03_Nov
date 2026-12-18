import { PLACEHOLDER_JACKPOT_POLICY, type JackpotPolicy } from './jackpot.handoff';
import { generateGrid } from './reel.generator';
import { seededRandomInt } from './seeded.random';
import { GAME_MATH_STATUS } from './spin.constants';
import { RESOLVER_COMPONENTS, resolveSpin } from './spin.resolver';

export const SIGNOFF_SPINS = 10_000_000;
export const TARGET_MIN_PCT = 95.9;
export const TARGET_MAX_PCT = 96.1;
export const DEFAULT_BET = 10;

export interface RtpReport {
  seed: number;
  spins: number;
  bet: number;
  totalStaked: number;
  totalReturned: number;
  /** Single whole-game return figure, in %. */
  returnPct: number;
  /** Share of the stake each component returned, in %. */
  byComponent: { base: number; freeGames: number; jackpot: number };
  counts: { baseWinSpins: number; freeGameTriggers: number; jackpotHits: number };
  withinTarget: boolean;
  /** False when the math is placeholder, a component is not implemented or the spin count is short. */
  valid: boolean;
  invalidReasons: string[];
  signedOff: boolean;
  generatedAt: string;
  gitSha?: string;
}

export interface RtpEnvironment {
  gameMath: 'placeholder' | 'final';
  components: { base: boolean; freeGames: boolean; jackpot: boolean };
}

/** The validity gate and target check: a placeholder or incomplete run can never be signed off. */
export function evaluateRtpReport(
  figures: { spins: number; returnPct: number },
  env: RtpEnvironment,
): Pick<RtpReport, 'withinTarget' | 'valid' | 'invalidReasons' | 'signedOff'> {
  const invalidReasons: string[] = [];
  if (env.gameMath !== 'final') invalidReasons.push('game math is placeholder');
  if (!env.components.base) invalidReasons.push('base wins not implemented');
  if (!env.components.freeGames) invalidReasons.push('free games not implemented');
  if (!env.components.jackpot) invalidReasons.push('jackpot not implemented');
  if (figures.spins !== SIGNOFF_SPINS) invalidReasons.push(`spins != ${SIGNOFF_SPINS}`);
  const withinTarget = figures.returnPct >= TARGET_MIN_PCT && figures.returnPct <= TARGET_MAX_PCT;
  const valid = invalidReasons.length === 0;
  return { withinTarget, valid, invalidReasons, signedOff: valid && withinTarget };
}

const toCents = (units: number): number => Math.round(units * 100);

/** Plays `spins` spins through the live resolver with a seeded random source. */
export function simulateRtp(opts: {
  spins: number;
  seed: number;
  bet?: number;
  policy?: JackpotPolicy;
}): RtpReport {
  const { spins, seed, bet = DEFAULT_BET, policy = PLACEHOLDER_JACKPOT_POLICY } = opts;
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) {
    throw new RangeError(`seed must be an integer in [0, 2^32): ${seed}`);
  }
  const randomInt = seededRandomInt(seed);
  // Integer cents, so millions of additions cannot drift.
  let baseCents = 0;
  let freeCents = 0;
  let jackpotCents = 0;
  const counts = { baseWinSpins: 0, freeGameTriggers: 0, jackpotHits: 0 };
  for (let i = 0; i < spins; i++) {
    const r = resolveSpin(generateGrid(randomInt), bet, policy);
    const base = toCents(r.evaluation.totalWin);
    baseCents += base;
    freeCents += toCents(r.freeGameWin);
    jackpotCents += toCents(r.jackpotWin);
    if (base > 0) counts.baseWinSpins++;
    if (r.freeGameWin > 0) counts.freeGameTriggers++;
    if (r.handoff.trigger) counts.jackpotHits++;
  }
  const stakedCents = toCents(bet) * spins;
  const pct = (cents: number): number => (stakedCents === 0 ? 0 : (cents / stakedCents) * 100);
  const returnedCents = baseCents + freeCents + jackpotCents;
  const returnPct = pct(returnedCents);
  return {
    seed,
    spins,
    bet,
    totalStaked: stakedCents / 100,
    totalReturned: returnedCents / 100,
    returnPct,
    byComponent: { base: pct(baseCents), freeGames: pct(freeCents), jackpot: pct(jackpotCents) },
    counts,
    ...evaluateRtpReport(
      { spins, returnPct },
      { gameMath: GAME_MATH_STATUS, components: RESOLVER_COMPONENTS },
    ),
    generatedAt: new Date().toISOString(),
    gitSha: process.env.GIT_SHA,
  };
}
