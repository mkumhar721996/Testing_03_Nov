import { randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import { STARTING_BALANCE } from '../player/player.constants';
import type { JackpotHandoff } from './jackpot.handoff';
import type { Grid } from './spin.constants';
import { evaluateSpin } from './spin.evaluator';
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

interface SpinRow {
  id: string;
  player_id: string;
  bet: string;
  grid: Grid;
  total_win: string | null;
  jackpot_trigger: boolean;
  spun_at: Date;
  free_session_id: string | null;
  free_spin_index: number | null;
  paid_win: string | null;
}

interface SessionRow {
  id: string;
  player_id: string;
  bet: string;
  spins_total: number;
  spins_played: number;
  multiplier: string;
  won_total: string;
  completed_at: Date | null;
}

function toRecord(r: SpinRow): SpinRecord {
  return {
    id: r.id,
    playerId: r.player_id,
    bet: Number(r.bet),
    grid: r.grid,
    // Rows from before migration 002 have no stored win; recompute it.
    totalWin:
      r.total_win === null ? evaluateSpin(r.grid, Number(r.bet)).totalWin : Number(r.total_win),
    jackpotTrigger: r.jackpot_trigger,
    spunAt: r.spun_at,
    // Null for rows from before migration 006.
    freeSessionId: r.free_session_id,
    freeSpinIndex: r.free_spin_index,
    paidWin: r.paid_win === null ? null : Number(r.paid_win),
  };
}

function toSession(r: SessionRow): FreeGamesSession {
  return {
    id: r.id,
    playerId: r.player_id,
    bet: Number(r.bet),
    spinsTotal: r.spins_total,
    spinsPlayed: r.spins_played,
    multiplier: Number(r.multiplier),
    wonTotal: Number(r.won_total),
    completedAt: r.completed_at,
  };
}

const INSERT_SPIN = `INSERT INTO spin_records
  (id, player_id, bet, grid, total_win, jackpot_trigger, spun_at, free_session_id, free_spin_index, paid_win)
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`;

function spinParams(record: SpinRecord): unknown[] {
  return [
    record.id,
    record.playerId,
    record.bet,
    JSON.stringify(record.grid),
    record.totalWin,
    record.jackpotTrigger,
    record.spunAt,
    record.freeSessionId ?? null,
    record.freeSpinIndex ?? null,
    record.paidWin ?? null,
  ];
}

export class PgSpinRepository implements SpinRepository {
  constructor(private readonly pool: Pool) {}

  private async inTransaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await work(client);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async saveWithJackpot(
    record: SpinRecord,
    handoff: JackpotHandoff,
    freeGames?: NewFreeGames,
  ): Promise<void> {
    await this.inTransaction(async (client) => {
      await client.query(INSERT_SPIN, spinParams(record));
      // Single atomic increment; the row lock serialises concurrent spins.
      await client.query('UPDATE jackpot_pools SET amount = amount + $1 WHERE pool = $2', [
        handoff.contribution,
        handoff.pool,
      ]);
      if (freeGames) {
        await client.query(
          `INSERT INTO free_game_sessions (id, player_id, bet, spins_total, multiplier)
           VALUES ($1, $2, $3, $4, $5)`,
          [randomUUID(), record.playerId, freeGames.bet, freeGames.spinsTotal, freeGames.multiplier],
        );
      }
    });
  }

  async findByPlayer(playerId: string): Promise<SpinRecord[]> {
    const { rows } = await this.pool.query<SpinRow>(
      'SELECT * FROM spin_records WHERE player_id = $1 ORDER BY spun_at',
      [playerId],
    );
    return rows.map(toRecord);
  }

  async getActiveFreeGames(playerId: string): Promise<FreeGamesSession | null> {
    const { rows } = await this.pool.query<SessionRow>(
      'SELECT * FROM free_game_sessions WHERE player_id = $1 AND completed_at IS NULL',
      [playerId],
    );
    return rows.length ? toSession(rows[0]) : null;
  }

  /**
   * One transaction under a row lock on the session: a retry of the same index waits, then replays the
   * stored spin, so a spin is stored, advanced and credited exactly once.
   */
  async playFreeSpin(
    playerId: string,
    expectedIndex: number,
    play: (session: FreeGamesSession) => FreeSpinPlay,
  ): Promise<FreeSpinSaved> {
    return this.inTransaction(async (client) => {
      const locked = await client.query<SessionRow>(
        'SELECT * FROM free_game_sessions WHERE player_id = $1 AND completed_at IS NULL FOR UPDATE',
        [playerId],
      );
      if (!locked.rows.length) throw new NoActiveFreeGamesError();
      const session = toSession(locked.rows[0]);

      if (expectedIndex <= session.spinsPlayed) {
        const stored = await client.query<SpinRow>(
          'SELECT * FROM spin_records WHERE free_session_id = $1 AND free_spin_index = $2',
          [session.id, expectedIndex],
        );
        return {
          session,
          record: toRecord(stored.rows[0]),
          balance: await this.balanceOf(client, playerId),
          replay: true,
        };
      }
      if (expectedIndex !== session.spinsPlayed + 1) {
        throw new FreeSpinOutOfOrderError(session.spinsPlayed + 1);
      }

      const { record, paid } = play(session);
      const stored: SpinRecord = {
        ...record,
        freeSessionId: session.id,
        freeSpinIndex: expectedIndex,
        paidWin: paid,
      };
      await client.query(INSERT_SPIN, spinParams(stored));
      const updated = await client.query<SessionRow>(
        `UPDATE free_game_sessions
         SET spins_played = spins_played + 1,
             won_total = won_total + $2,
             completed_at = CASE WHEN spins_played + 1 >= spins_total THEN now() ELSE NULL END
         WHERE id = $1 RETURNING *`,
        [session.id, paid],
      );
      // Credit from the starting balance when the player has no stored row yet.
      const credited = await client.query<{ balance: string }>(
        `INSERT INTO players (id, balance) VALUES ($1, $2::numeric + $3::numeric)
         ON CONFLICT (id) DO UPDATE SET balance = players.balance + $2::numeric
         RETURNING balance`,
        [playerId, paid, STARTING_BALANCE],
      );
      return {
        session: toSession(updated.rows[0]),
        record: stored,
        balance: Number(credited.rows[0].balance),
        replay: false,
      };
    });
  }

  private async balanceOf(client: PoolClient, playerId: string): Promise<number> {
    const { rows } = await client.query<{ balance: string }>(
      'SELECT balance FROM players WHERE id = $1',
      [playerId],
    );
    return rows.length ? Number(rows[0].balance) : STARTING_BALANCE;
  }

  async poolAmount(pool: string): Promise<number> {
    const { rows } = await this.pool.query<{ amount: string }>(
      'SELECT amount FROM jackpot_pools WHERE pool = $1',
      [pool],
    );
    return Number(rows[0]?.amount ?? 0);
  }
}
