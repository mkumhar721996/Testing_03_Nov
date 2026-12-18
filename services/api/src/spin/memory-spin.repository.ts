import { randomUUID } from 'node:crypto';
import { STARTING_BALANCE } from '../player/player.constants';
import type { JackpotHandoff } from './jackpot.handoff';
import type { SpinRecord } from './spin.record';
import {
  FreeSpinOutOfOrderError,
  NoActiveFreeGamesError,
  type FreeGamesSession,
  type FreeSpinPlay,
  type FreeSpinSaved,
  type NewFreeGames,
  type SpinRepository,
} from './spin.repository';

/** In-memory stand-in for tests; mirrors the rules of PgSpinRepository. */
export class MemorySpinRepository implements SpinRepository {
  saved: SpinRecord[] = [];
  handoffs: JackpotHandoff[] = [];
  sessions: FreeGamesSession[] = [];
  balances = new Map<string, number>();

  async saveWithJackpot(record: SpinRecord, handoff: JackpotHandoff, freeGames?: NewFreeGames) {
    this.saved.push(record);
    this.handoffs.push(handoff);
    if (freeGames) {
      this.sessions.push({
        id: randomUUID(),
        playerId: record.playerId,
        ...freeGames,
        spinsPlayed: 0,
        wonTotal: 0,
        completedAt: null,
      });
    }
  }

  async findByPlayer(playerId: string) {
    return this.saved.filter((r) => r.playerId === playerId);
  }

  async getActiveFreeGames(playerId: string) {
    return this.sessions.find((s) => s.playerId === playerId && !s.completedAt) ?? null;
  }

  async playFreeSpin(
    playerId: string,
    expectedIndex: number,
    play: (session: FreeGamesSession) => FreeSpinPlay,
  ): Promise<FreeSpinSaved> {
    const session = await this.getActiveFreeGames(playerId);
    if (!session) throw new NoActiveFreeGamesError();
    const balance = this.balances.get(playerId) ?? STARTING_BALANCE;
    if (expectedIndex <= session.spinsPlayed) {
      const record = this.saved.find(
        (r) => r.freeSessionId === session.id && r.freeSpinIndex === expectedIndex,
      )!;
      return { session, record, balance, replay: true };
    }
    if (expectedIndex !== session.spinsPlayed + 1) throw new FreeSpinOutOfOrderError(session.spinsPlayed + 1);
    const { record, paid } = play(session);
    const stored = { ...record, freeSessionId: session.id, freeSpinIndex: expectedIndex, paidWin: paid };
    this.saved.push(stored);
    session.spinsPlayed += 1;
    session.wonTotal = Math.round((session.wonTotal + paid) * 100) / 100;
    if (session.spinsPlayed >= session.spinsTotal) session.completedAt = new Date();
    const credited = Math.round((balance + paid) * 100) / 100;
    this.balances.set(playerId, credited);
    return { session, record: stored, balance: credited, replay: false };
  }
}
