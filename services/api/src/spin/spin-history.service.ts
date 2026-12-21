import { Inject, Injectable } from '@nestjs/common';
import { evaluateSpin } from './spin.evaluator';
import type { SpinRecord } from './spin.record';
import type { SpinRepository } from './spin.repository';
import { SPIN_REPOSITORY } from './spin.service';

export interface SpinHistoryRow {
  id: string;
  /** ISO 8601 */
  spunAt: string;
  stake: number;
  result: string;
  winAmount: number;
  jackpot: boolean;
}

function resultText(record: SpinRecord): string {
  const lines = evaluateSpin(record.grid, record.bet).wins.length;
  if (lines === 0) return 'No win';
  return lines === 1 ? 'Win on 1 line' : `Win on ${lines} lines`;
}

@Injectable()
export class SpinHistoryService {
  constructor(@Inject(SPIN_REPOSITORY) private readonly spins: SpinRepository) {}

  /** Every spin of one player, newest first. */
  async list(playerId: string): Promise<SpinHistoryRow[]> {
    const records = await this.spins.findByPlayer(playerId);
    // Reversing first makes a same-millisecond pair keep the later insert on top (sort is stable).
    return [...records]
      .reverse()
      .sort((a, b) => b.spunAt.getTime() - a.spunAt.getTime())
      .map((r) => ({
        id: r.id,
        spunAt: r.spunAt.toISOString(),
        stake: r.bet,
        result: resultText(r),
        winAmount: r.totalWin,
        jackpot: r.jackpotTrigger,
      }));
  }
}
