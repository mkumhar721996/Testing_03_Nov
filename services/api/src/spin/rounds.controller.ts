import { Controller, Get, Headers, Inject } from '@nestjs/common';
import { assertGuestId } from '../player/guest-id';
import type { SpinRepository } from './spin.repository';
import { SPIN_REPOSITORY } from './spin.service';

export const RECENT_ROUNDS_LIMIT = 20;

export interface RoundRow {
  id: string;
  bet: number;
  result: 'win' | 'loss';
  win: number;
  /** Null for rounds recorded before the balance was stored. */
  balanceAfter: number | null;
  playedAt: string;
}

@Controller('rounds')
export class RoundsController {
  constructor(@Inject(SPIN_REPOSITORY) private readonly spins: SpinRepository) {}

  /** The caller's newest rounds, newest first. */
  @Get()
  async recent(@Headers('x-guest-id') guestId: string | undefined): Promise<{ rounds: RoundRow[] }> {
    const records = await this.spins.findRecentByPlayer(assertGuestId(guestId), RECENT_ROUNDS_LIMIT);
    return {
      rounds: records.map((r) => ({
        id: r.id,
        bet: r.bet,
        result: r.totalWin > 0 ? 'win' : 'loss',
        win: r.totalWin,
        balanceAfter: r.balanceAfter,
        playedAt: r.spunAt.toISOString(),
      })),
    };
  }
}
