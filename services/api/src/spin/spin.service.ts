import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { PLAYER_REPOSITORY, type PlayerRepository } from '../player/player.repository';
import { allowedBetSteps } from './bet.limits';
import { validateBet } from './bet.validator';
import { BET_LIMITS_REPOSITORY, type BetLimitsRepository } from './bet-limits.repository';
import { JackpotPolicy } from './jackpot.handoff';
import type { RandomInt } from './reel.generator';
import type { Grid } from './spin.constants';
import { evaluateSpin, type SpinResult } from './spin.evaluator';
import {
  InsufficientBalanceError,
  type SpinRepository,
  type StoredSpin,
} from './spin.repository';

export const SPIN_REPOSITORY = 'SPIN_REPOSITORY';
export const JACKPOT_POLICY = 'JACKPOT_POLICY';
export const GRID_GENERATOR = 'GRID_GENERATOR';

const HISTORY_SIZE = 20;

export interface SpinOutcome {
  spinId: string;
  grid: Grid;
  bet: number;
  evaluation: SpinResult;
  jackpotTrigger: boolean;
  /** The player's balance after this spin was settled. */
  balance: number;
  payout: number;
}

export interface SpinConfig {
  steps: number[];
  balance: number;
}

export interface HistoryRow {
  id: string;
  spunAt: Date;
  bet: number;
  result: string;
  payout: number;
}

function toOutcome(s: StoredSpin): SpinOutcome {
  return {
    spinId: s.spinId,
    grid: s.grid,
    bet: s.bet,
    evaluation: s.evaluation,
    jackpotTrigger: s.jackpotTrigger,
    balance: s.balance,
    payout: s.payout,
  };
}

function summarize(e: SpinResult): string {
  const parts = e.wins.map((w) => `Payline ${w.payline}`);
  if (e.scatterWin) parts.push(`${e.scatterWin.count} Scatters`);
  return parts.length ? parts.join(', ') : 'No win';
}

@Injectable()
export class SpinService {
  constructor(
    @Inject(SPIN_REPOSITORY) private readonly repo: SpinRepository,
    @Inject(JACKPOT_POLICY) private readonly policy: JackpotPolicy,
    @Inject(GRID_GENERATOR) private readonly generate: (randomInt?: RandomInt) => Grid,
    @Inject(PLAYER_REPOSITORY) private readonly players: PlayerRepository,
    @Inject(BET_LIMITS_REPOSITORY) private readonly limits: BetLimitsRepository,
  ) {}

  async config(playerId: string): Promise<SpinConfig> {
    const [limits, balance] = await Promise.all([
      this.limits.getLimits(),
      this.players.getBalance(playerId),
    ]);
    return { steps: allowedBetSteps(limits), balance };
  }

  async history(playerId: string): Promise<HistoryRow[]> {
    const spins = await this.repo.findRecent(playerId, HISTORY_SIZE);
    return spins.map((s) => ({
      id: s.spinId,
      spunAt: s.spunAt,
      bet: s.bet,
      result: summarize(s.evaluation),
      payout: s.payout,
    }));
  }

  async find(playerId: string, spinId: string): Promise<SpinOutcome> {
    const stored = await this.repo.findById(playerId, spinId);
    if (!stored) throw new NotFoundException('Spin not found.');
    return toOutcome(stored);
  }

  /**
   * The grid is generated here only; no client input can reach it. The same `spinId` always returns
   * the stored spin, so a client that lost its connection can ask again without a second debit or
   * credit.
   */
  async spin(playerId: string, bet: number, spinId: string): Promise<SpinOutcome> {
    const existing = await this.repo.findById(playerId, spinId);
    if (existing) return toOutcome(existing);

    const [balance, limits] = await Promise.all([
      this.players.getBalance(playerId),
      this.limits.getLimits(),
    ]);
    const check = validateBet(bet, balance, allowedBetSteps(limits));
    if (!check.ok) throw new BadRequestException(check.message);

    const grid = this.generate();
    const handoff = this.policy.decide(grid, bet);
    // Evaluated once so the stored win and the returned win cannot differ.
    const evaluation = evaluateSpin(grid, bet);
    try {
      const { outcome } = await this.repo.settle({
        spinId,
        playerId,
        bet,
        grid,
        evaluation,
        handoff,
        spunAt: new Date(),
      });
      return toOutcome(outcome);
    } catch (err) {
      if (err instanceof InsufficientBalanceError) throw new BadRequestException(err.message);
      throw err;
    }
  }
}
