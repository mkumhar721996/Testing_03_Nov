import { randomUUID } from 'node:crypto';
import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { PLAYER_REPOSITORY, type PlayerRepository } from '../player/player.repository';
import { validateBet } from './bet.validator';
import { JackpotPolicy } from './jackpot.handoff';
import type { RandomInt } from './reel.generator';
import type { Grid } from './spin.constants';
import { evaluateSpin, type SpinResult } from './spin.evaluator';
import type { SpinRepository } from './spin.repository';

export const SPIN_REPOSITORY = 'SPIN_REPOSITORY';
export const JACKPOT_POLICY = 'JACKPOT_POLICY';
export const GRID_GENERATOR = 'GRID_GENERATOR';

export interface SpinOutcome {
  spinId: string;
  grid: Grid;
  bet: number;
  evaluation: SpinResult;
  jackpotTrigger: boolean;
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
    // Read only: the debit belongs to the wallet story.
    const balance = await this.players.getBalance(playerId);
    const check = validateBet(bet, balance);
    if (!check.ok) throw new BadRequestException(check.message);

    const grid = this.generate();
    const handoff = this.policy.decide(grid, bet);
    // Evaluated once so the stored win and the returned win cannot differ.
    const evaluation = evaluateSpin(grid, bet);
    const spinId = randomUUID();
    await this.repo.saveWithJackpot(
      {
        id: spinId,
        playerId,
        bet,
        grid,
        totalWin: evaluation.totalWin,
        jackpotTrigger: handoff.trigger,
        spunAt: new Date(),
      },
      handoff,
    );
    return { spinId, grid, bet, evaluation, jackpotTrigger: handoff.trigger };
  }

  /** Pays out the spin's stored win once; a repeat answers credited 0. */
  async collect(
    playerId: string,
    spinId: string,
  ): Promise<{ credited: number; balance: number; alreadyCollected: boolean }> {
    const result = await this.repo.collectWin(playerId, spinId);
    if (result.status === 'not-found') {
      throw new NotFoundException('There is no win to collect for that spin.');
    }
    if (result.status === 'already-collected') {
      return { credited: 0, balance: result.balance, alreadyCollected: true };
    }
    return { credited: result.credited, balance: result.balance, alreadyCollected: false };
  }
}
