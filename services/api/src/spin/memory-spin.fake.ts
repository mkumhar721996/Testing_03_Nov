// In-memory test doubles mirroring PgSpinRepository.settle and the player balance; used by specs only.
import type { PlayerRepository } from '../player/player.repository';
import type { SpinRecord } from './spin.record';
import {
  InsufficientBalanceError,
  type SettleInput,
  type SpinRepository,
  type StoredSpin,
} from './spin.repository';

export class MemoryPlayers implements PlayerRepository {
  constructor(public balances: Record<string, number> = {}) {}
  async getBalance(playerId: string) {
    return this.balances[playerId] ?? 100;
  }
}

export class MemorySpinRepository implements SpinRepository {
  saved: (StoredSpin & { playerId: string })[] = [];
  handoffs: SettleInput['handoff'][] = [];

  constructor(private readonly players: MemoryPlayers) {}

  async settle(input: SettleInput) {
    const existing = await this.findById(input.playerId, input.spinId);
    if (existing) return { outcome: existing, replayed: true };
    const before = await this.players.getBalance(input.playerId);
    if (before < input.bet) throw new InsufficientBalanceError();
    const balance = before - input.bet + input.evaluation.totalWin;
    this.players.balances[input.playerId] = balance;
    const outcome: StoredSpin = {
      spinId: input.spinId,
      bet: input.bet,
      grid: input.grid,
      evaluation: input.evaluation,
      payout: input.evaluation.totalWin,
      balance,
      jackpotTrigger: input.handoff.trigger,
      spunAt: input.spunAt,
    };
    this.saved.push({ ...outcome, playerId: input.playerId });
    this.handoffs.push(input.handoff);
    return { outcome, replayed: false };
  }

  async findById(playerId: string, spinId: string) {
    return this.saved.find((s) => s.playerId === playerId && s.spinId === spinId) ?? null;
  }

  async findRecent(playerId: string, limit: number) {
    return this.saved
      .filter((s) => s.playerId === playerId)
      .reverse()
      .slice(0, limit);
  }

  async findByPlayer(playerId: string): Promise<SpinRecord[]> {
    return this.saved
      .filter((s) => s.playerId === playerId)
      .map((s) => ({
        id: s.spinId,
        playerId,
        bet: s.bet,
        grid: s.grid,
        totalWin: s.payout,
        jackpotTrigger: s.jackpotTrigger,
        spunAt: s.spunAt,
      }));
  }
}
