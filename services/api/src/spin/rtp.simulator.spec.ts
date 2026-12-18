import { afterEach, describe, expect, it, vi } from 'vitest';
import { PLACEHOLDER_JACKPOT_POLICY } from './jackpot.handoff';
import { evaluateRtpReport, simulateRtp, SIGNOFF_SPINS, type RtpReport } from './rtp.simulator';
import * as resolverModule from './spin.resolver';
import * as constantsModule from './spin.constants';

afterEach(() => vi.restoreAllMocks());

describe('simulateRtp', () => {
  it('rejects a seed that is not a uint32 integer', () => {
    for (const seed of [NaN, 1.5, -1, 2 ** 32]) {
      expect(() => simulateRtp({ spins: 1, seed })).toThrow(/seed/);
    }
  });

  it('reports one whole-game figure with correct arithmetic, deterministically', () => {
    const r = simulateRtp({ spins: 10_000, seed: 1, bet: 10 });
    expect(r.totalStaked).toBe(100_000);
    expect(r.returnPct).toBeCloseTo((r.totalReturned / r.totalStaked) * 100, 10);
    expect(typeof r.returnPct).toBe('number');
    expect(simulateRtp({ spins: 10_000, seed: 1 })).toEqual({ ...r, generatedAt: expect.any(String) });
  });

  it('reports free-game and jackpot components as zero until STORY-084/085 land', () => {
    const r = simulateRtp({ spins: 10_000, seed: 1 });
    // free games and jackpot are not implemented yet (STORY-084/085): they contribute nothing
    expect(r.byComponent.freeGames).toBe(0);
    expect(r.byComponent.jackpot).toBe(0);
    expect(r.counts.jackpotHits).toBe(0);
  });

  it('counts a jackpot trigger from the policy', () => {
    const alwaysJackpot = {
      decide: () => ({ pool: 'p', contribution: 0, trigger: true }),
    };
    expect(simulateRtp({ spins: 1, seed: 1, policy: alwaysJackpot }).counts.jackpotHits).toBe(1);
  });

  it('is never signed off on placeholder math or missing components', () => {
    const r = simulateRtp({ spins: 1_000, seed: 1 });
    expect(r.valid).toBe(false);
    expect(r.invalidReasons).toEqual(
      expect.arrayContaining([
        'game math is placeholder',
        'free games not implemented',
        'jackpot not implemented',
        'spins != 10000000',
      ]),
    );
    expect(r.signedOff).toBe(false);
    expect(simulateRtp({ spins: 1, seed: 1, policy: PLACEHOLDER_JACKPOT_POLICY }).signedOff).toBe(false);
  });
});

describe('evaluateRtpReport', () => {
  const base = { spins: SIGNOFF_SPINS } as Pick<RtpReport, 'spins'>;

  it('accepts 95.90 and 96.10, rejects outside', () => {
    const ok = { gameMath: 'final', components: { base: true, freeGames: true, jackpot: true } } as const;
    expect(evaluateRtpReport({ ...base, returnPct: 95.9 }, ok).withinTarget).toBe(true);
    expect(evaluateRtpReport({ ...base, returnPct: 96.1 }, ok).withinTarget).toBe(true);
    expect(evaluateRtpReport({ ...base, returnPct: 95.899 }, ok).withinTarget).toBe(false);
    expect(evaluateRtpReport({ ...base, returnPct: 96.101 }, ok).withinTarget).toBe(false);
  });

  it('signs off only when valid and in band', () => {
    const ok = { gameMath: 'final', components: { base: true, freeGames: true, jackpot: true } } as const;
    const good = evaluateRtpReport({ ...base, returnPct: 96 }, ok);
    expect(good.valid).toBe(true);
    expect(good.signedOff).toBe(true);
    const placeholder = evaluateRtpReport({ ...base, returnPct: 96 }, { ...ok, gameMath: 'placeholder' });
    expect(placeholder.withinTarget).toBe(true);
    expect(placeholder.signedOff).toBe(false);
  });

  it('simulateRtp reads the live flags', () => {
    vi.spyOn(resolverModule, 'RESOLVER_COMPONENTS', 'get').mockReturnValue({
      base: true,
      freeGames: true,
      jackpot: true,
    });
    vi.spyOn(constantsModule, 'GAME_MATH_STATUS', 'get').mockReturnValue('final');
    const r = simulateRtp({ spins: 100, seed: 1 });
    expect(r.invalidReasons).toEqual(['spins != 10000000']);
  });
});
