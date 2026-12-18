import { randomUUID } from 'node:crypto';
import { BadRequestException, ConflictException, Inject, Injectable } from '@nestjs/common';
import { PLAYER_REPOSITORY, type PlayerRepository } from '../player/player.repository';
import { validateBet } from './bet.validator';
import { applyFreeMultiplier, countScatters, triggersFreeGames } from './free-games';
import { JackpotPolicy } from './jackpot.handoff';
import type { RandomInt } from './reel.generator';
import { FREE_GAMES, type Grid } from './spin.constants';
import { evaluateSpin, type SpinResult } from './spin.evaluator';
import {
  FreeSpinOutOfOrderError,
  NoActiveFreeGamesError,
  type FreeGamesSession,
  type SpinRepository,
} from './spin.repository';

export const SPIN_REPOSITORY = 'SPIN_REPOSITORY';
export const JACKPOT_POLICY = 'JACKPOT_POLICY';
export const GRID_GENERATOR = 'GRID_GENERATOR';

export interface SpinOutcome {
  grid: Grid;
  bet: number;
  evaluation: SpinResult;
  jackpotTrigger: boolean;
  /** Set when this spin started free games. */
  freeGames: { spins: number; multiplier: number } | null;
}

export interface FreeSpinOutcome {
  grid: Grid;
  evaluation: SpinResult;
  multiplier: number;
  /** The win after the multiplier, as credited. */
  paid: number;
  scatterCount: number;
  freeSpin: { index: number; total: number; remaining: number };
  completed: boolean;
  balance: number;
  replay: boolean;
}

export interface FreeGamesState {
  active: boolean;
  spinsTotal: number;
  spinsPlayed: number;
  multiplier: number;
  wonTotal: number;
  balance: number;
}

@Injectable()
export class SpinService {
  constructor(
    @Inject(SPIN_REPOSITORY) private readonly repo: SpinRepository,
    @Inject(JACKPOT_POLICY) private readonly policy: JackpotPolicy,
    @Inject(GRID_GENERATOR) private readonly generate: (randomInt?: RandomInt) => Grid,
    @Inject(PLAYER_REPOSITORY) private readonly players: PlayerRepository,
  ) {}

  /** The grid is generated here only; no client input can reach it. */
  async spin(playerId: string, bet: number): Promise<SpinOutcome> {
    if (await this.repo.getActiveFreeGames(playerId)) {
      throw new ConflictException('Free games are running. Play the free spins first.');
    }
    // Read only: the debit belongs to the wallet story.
    const balance = await this.players.getBalance(playerId);
    const check = validateBet(bet, balance);
    if (!check.ok) throw new BadRequestException(check.message);

    const grid = this.generate();
    const handoff = this.policy.decide(grid, bet);
    // Evaluated once so the stored win and the returned win cannot differ.
    const evaluation = evaluateSpin(grid, bet);
    const freeGames = triggersFreeGames(grid)
      ? { spins: FREE_GAMES.spins, multiplier: FREE_GAMES.multiplier }
      : null;
    await this.repo.saveWithJackpot(
      {
        id: randomUUID(),
        playerId,
        bet,
        grid,
        totalWin: evaluation.totalWin,
        jackpotTrigger: handoff.trigger,
        spunAt: new Date(),
      },
      handoff,
      freeGames ? { bet, spinsTotal: freeGames.spins, multiplier: freeGames.multiplier } : undefined,
    );
    return { grid, bet, evaluation, jackpotTrigger: handoff.trigger, freeGames };
  }

  /**
   * Plays free spin `index`. No bet is charged and scatters never start another session. The bet and
   * multiplier come from the stored session, never from the client.
   */
  async playFreeSpin(playerId: string, index: number): Promise<FreeSpinOutcome> {
    if (!Number.isInteger(index) || index < 1) {
      throw new BadRequestException('index must be a whole number from 1.');
    }
    try {
      const saved = await this.repo.playFreeSpin(playerId, index, (session: FreeGamesSession) => {
        const grid = this.generate();
        const evaluation = evaluateSpin(grid, session.bet);
        return {
          paid: applyFreeMultiplier(evaluation.totalWin, session.multiplier),
          record: {
            id: randomUUID(),
            playerId,
            bet: session.bet,
            grid,
            totalWin: evaluation.totalWin,
            jackpotTrigger: false,
            spunAt: new Date(),
          },
        };
      });
      const { session, record } = saved;
      return {
        grid: record.grid,
        evaluation: evaluateSpin(record.grid, record.bet),
        multiplier: session.multiplier,
        paid: record.paidWin ?? 0,
        scatterCount: countScatters(record.grid),
        freeSpin: { index, total: session.spinsTotal, remaining: session.spinsTotal - index },
        completed: index >= session.spinsTotal,
        balance: saved.balance,
        replay: saved.replay,
      };
    } catch (err) {
      if (err instanceof NoActiveFreeGamesError || err instanceof FreeSpinOutOfOrderError) {
        throw new ConflictException(err.message);
      }
      throw err;
    }
  }

  /** The running session (or an inactive state) with the stored balance, for a client that reconnects. */
  async getFreeGames(playerId: string): Promise<FreeGamesState> {
    const session = await this.repo.getActiveFreeGames(playerId);
    const balance = await this.players.getBalance(playerId);
    return {
      active: session !== null,
      spinsTotal: session?.spinsTotal ?? 0,
      spinsPlayed: session?.spinsPlayed ?? 0,
      multiplier: session?.multiplier ?? 0,
      wonTotal: session?.wonTotal ?? 0,
      balance,
    };
  }
}
