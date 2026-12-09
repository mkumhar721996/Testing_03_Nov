import { randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import { STARTING_BALANCE } from '../player/player.constants';
import type { Grid } from './spin.constants';
import { evaluateSpin, type SpinResult } from './spin.evaluator';
import type { SpinRecord } from './spin.record';
import {
  InsufficientBalanceError,
  type SettleInput,
  type SpinRepository,
  type StoredSpin,
} from './spin.repository';

interface SpinRow {
  id: string;
  player_id: string;
  bet: string;
  grid: Grid;
  total_win: string | null;
  payout: string | null;
  result: { evaluation: SpinResult; balance: number } | null;
  jackpot_trigger: boolean;
  spun_at: Date;
}

export class PgSpinRepository implements SpinRepository {
  constructor(private readonly pool: Pool) {}

  async settle(input: SettleInput) {
    const { spinId, playerId, bet, grid, evaluation, handoff, spunAt } = input;
    const win = evaluation.totalWin;
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      // Created on first spin; a refused spin rolls it back, so asking never leaves a row.
      await client.query(
        'INSERT INTO players (id, balance) VALUES ($1, $2) ON CONFLICT DO NOTHING',
        [playerId, STARTING_BALANCE],
      );
      // The row lock serialises this player's spins, so two concurrent spins cannot overdraw and a
      // repeated spin id waits here and then sees the stored spin.
      const locked = await client.query<{ balance: string }>(
        'SELECT balance FROM players WHERE id = $1 FOR UPDATE',
        [playerId],
      );
      const before = Number(locked.rows[0].balance);

      const stored = await this.selectOne(client, playerId, spinId);
      if (stored) {
        await client.query('COMMIT');
        return { outcome: stored, replayed: true };
      }
      if (before < bet) throw new InsufficientBalanceError();

      const updated = await client.query<{ balance: string }>(
        'UPDATE players SET balance = balance - $2 + $3 WHERE id = $1 RETURNING balance',
        [playerId, bet, win],
      );
      const balance = Number(updated.rows[0].balance);

      await client.query(
        `INSERT INTO spin_records
           (id, player_id, bet, grid, total_win, payout, result, jackpot_trigger, spun_at)
         VALUES ($1, $2, $3, $4, $5, $5, $6, $7, $8)`,
        [
          spinId,
          playerId,
          bet,
          JSON.stringify(grid),
          win,
          JSON.stringify({ evaluation, balance }),
          handoff.trigger,
          spunAt,
        ],
      );
      // Single atomic increment; the player row lock above already serialises this player.
      await client.query('UPDATE jackpot_pools SET amount = amount + $1 WHERE pool = $2', [
        handoff.contribution,
        handoff.pool,
      ]);
      await client.query(
        `INSERT INTO audit_entries (id, actor, entity, entity_id, before, after)
         VALUES ($1, $2, 'player_balance', $3, $4, $5)`,
        [
          randomUUID(),
          `guest:${playerId}`,
          playerId,
          JSON.stringify({ balance: before }),
          JSON.stringify({ balance, spinId, bet, payout: win }),
        ],
      );
      await client.query('COMMIT');
      return {
        outcome: {
          spinId,
          bet,
          grid,
          evaluation,
          payout: win,
          balance,
          jackpotTrigger: handoff.trigger,
          spunAt,
        },
        replayed: false,
      };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async findById(playerId: string, spinId: string): Promise<StoredSpin | null> {
    return this.selectOne(this.pool, playerId, spinId);
  }

  async findRecent(playerId: string, limit: number): Promise<StoredSpin[]> {
    const { rows } = await this.pool.query<SpinRow>(
      'SELECT * FROM spin_records WHERE player_id = $1 ORDER BY spun_at DESC LIMIT $2',
      [playerId, limit],
    );
    return Promise.all(rows.map((r) => this.toStored(this.pool, r)));
  }

  async findByPlayer(playerId: string): Promise<SpinRecord[]> {
    const { rows } = await this.pool.query<SpinRow>(
      'SELECT * FROM spin_records WHERE player_id = $1 ORDER BY spun_at',
      [playerId],
    );
    return rows.map((r) => ({
      id: r.id,
      playerId: r.player_id,
      bet: Number(r.bet),
      grid: r.grid,
      // Rows from before migration 002 have no stored win; recompute it.
      totalWin:
        r.total_win === null
          ? evaluateSpin(r.grid, Number(r.bet)).totalWin
          : Number(r.total_win),
      jackpotTrigger: r.jackpot_trigger,
      spunAt: r.spun_at,
    }));
  }

  async poolAmount(pool: string): Promise<number> {
    const { rows } = await this.pool.query<{ amount: string }>(
      'SELECT amount FROM jackpot_pools WHERE pool = $1',
      [pool],
    );
    return Number(rows[0]?.amount ?? 0);
  }

  private async selectOne(
    db: Pick<Pool | PoolClient, 'query'>,
    playerId: string,
    spinId: string,
  ): Promise<StoredSpin | null> {
    const { rows } = await db.query<SpinRow>(
      'SELECT * FROM spin_records WHERE id = $1 AND player_id = $2',
      [spinId, playerId],
    );
    return rows[0] ? this.toStored(db, rows[0]) : null;
  }

  private async toStored(db: Pick<Pool | PoolClient, 'query'>, r: SpinRow): Promise<StoredSpin> {
    const bet = Number(r.bet);
    // Rows from before migration 007 have no stored result; recompute it from grid and bet.
    const evaluation = r.result?.evaluation ?? evaluateSpin(r.grid, bet);
    let balance = r.result?.balance;
    if (balance === undefined) {
      const { rows } = await db.query<{ balance: string }>(
        'SELECT balance FROM players WHERE id = $1',
        [r.player_id],
      );
      balance = rows.length ? Number(rows[0].balance) : STARTING_BALANCE;
    }
    return {
      spinId: r.id,
      bet,
      grid: r.grid,
      evaluation,
      payout: r.payout === null ? evaluation.totalWin : Number(r.payout),
      balance,
      jackpotTrigger: r.jackpot_trigger,
      spunAt: r.spun_at,
    };
  }
}
